import { describe, expect, it } from "vitest";
import { removeLoadEntry, saveLoadEntry } from "../load-data";
import { noon, shiftDay } from "../load-week";
import { createSession } from "../logic";
import { createSeedProgram } from "../seed";
import type { LoadEntry, SportActivity, SportKind } from "../types";
import { patternNote, patterns } from "./patterns";

const origin = "2026-02-21";
const day = (dayOffset: number) => shiftDay(origin, dayOffset);
const plan = createSeedProgram(noon(origin).getTime());
const workout = plan.workouts[0];
workout.slots = [workout.slots[1]]; // Single working set, non-unilateral.
const slot = workout.slots[0];

function visit(offset: number, reps: number) {
  const startedAt = noon(day(offset)).getTime();
  const s = createSession(plan, workout.id, "gym-" + offset, startedAt);
  s.status = "done";
  s.finishedAt = startedAt + 60 * 60 * 1000;
  s.exercises[0].techniqueStable = true;
  Object.assign(s.exercises[0].sets[0], {reps, rir:2});
  return s;
}

function sport(offset: number, kind: SportKind = "squash", rpe = 8, minutes = 60): SportActivity {
  return {id: kind + offset, date:day(offset), kind, rpe, minutes};
}

const sessions = Array.from({length:11}, (_, i) => visit(i * 7, i % 2 ? 12 : 14));
const alternating = sessions.slice(1).map((_, i) =>
  i % 2 ? sport((i + 1) * 7 - 1, "step", 4) : sport((i + 1) * 7 - 1));
function find(entries: LoadEntry[], key = "squash-1", visits = sessions, end = day(70)) {
  return patterns(visits, entries, end, plan).find(p => p.key === key && p.slotId === slot.id)!;
}

describe("Within-exercise comparisons across sports", () => {
  it("compares interleaved observations, shows traceable evidence and never labels association as cause", () => {
    const entries = alternating.map(e => ({...e, note:"private text"}));
    const before = JSON.stringify([sessions, entries, plan]);
    const p = find(entries);
    expect(p).toMatchObject({ ready:true, exposed:{n:5, down:5}, control:{n:5, down:0} });
    expect(p.exposed.cases[0]).toMatchObject({
      date:day(7), id:"gym-7", priorDate:day(0), priorId:"gym-0", change:"down",
      rows:[{date:day(6), id:"squash6", rpe:8}],
    });
    expect(p.control.cases[0].change).toBe("up");
    expect(p.text).toContain("5 из 5");
    expect(patternNote).toContain("Дни без записей не считаем отдыхом");
    expect(JSON.stringify(p)).not.toContain("private text");
    expect(JSON.stringify([sessions, entries, plan])).toBe(before);
    expect(find([...entries].reverse(), "squash-1", [...sessions].reverse())).toEqual(p);
  });

  it("never puts unlogged days in the reference group, and recalculates after edits and deletes", () => {
    const e = alternating[0];
    const deleted = removeLoadEntry(alternating, e.kind, e.id);
    expect(find(deleted)).toMatchObject({ready:false, exposed:{n:4}, control:{n:5}});
    expect(find(saveLoadEntry(deleted, {...e, rpe:6}, sessions))).toMatchObject({exposed:{n:4},control:{n:6}});
    expect(find([])).toMatchObject({ready:false, exposed:{n:0}, control:{n:0}});
    expect(find([]).text).toContain("Мало данных");
    expect(patterns([], alternating, day(70))).toEqual([]);
  });

  it("withholds time-separated groups even when both have five results", () => {
    const e = alternating.map((r, i) => ({...r, kind:i < 5 ? "squash" as const : "step" as const, rpe:7}));
    expect(find(e)).toMatchObject({ready:false, exposed:{n:5}, control:{n:5}});
    expect(find(e).text).toContain("разным периодам");
  });

  it("distinguishes actual tournament status from estimated duration, club matches, and lag", () => {
    const tournament: SportActivity = {...sport(5), event:{format:"tournament", durations:[15, null, 25]}};
    const club: SportActivity = {...sport(13), event:{format:"club", durations:[20, 40]}};
    const e = [tournament, club];
    expect(find(e, "tournament-1")).toMatchObject({exposed:{n:0},control:{n:1}});
    expect(find(e, "tournament-2-3")).toMatchObject({exposed:{n:1},control:{n:0}});
    expect(find(e, "squash-2-3").exposed.cases[0].context).toContain("примерное");
    expect(find([...e, sport(6)], "squash-2-3").exposed.n).toBe(0);
    expect(find([{...tournament, date:day(6)}], "day-load").median).toBeNull();
    expect(find([club], "day-load").median).toBe(480);
  });

  it("does not peek beyond the chosen end or use partially observed future windows", () => {
    const t: SportActivity = {...sport(71), event:{format:"tournament", durations:[60]}};
    expect(find([t], "tournament-next", sessions, day(70)).exposed.n).toBe(0);
    expect(find([t], "tournament-next", sessions, day(71)).exposed.n).toBe(0);
    expect(find([t], "tournament-next", sessions, day(72)).exposed.n).toBe(1);
    expect(patterns(sessions, alternating, day(252), plan)).toEqual([]);
  });

  it("rejects same-day or overnight ordering ambiguity on either visit", () => {
    expect(find([...alternating,sport(7)])).toMatchObject({exposed:{n:4},control:{n:4}});
    const overnight = {...sessions[1], startedAt:noon(day(6)).getTime()};
    const altered = sessions.map((s,i) => i === 1 ? overnight : s);
    expect(find(alternating, "squash-1", altered)).toMatchObject({exposed:{n:4},control:{n:4}});
  });

  it("resets on deload, change of plan, weight, or missing RIR, without reviving older segments", () => {
    for (const kind of ["deload", "range", "weight", "rir"]) {
      const last = visit(70,14);
      const log = last.exercises[0];
      if (kind === "deload") last.deloadApplied = true;
      if (kind === "range") log.repMax += 1;
      if (kind === "weight") log.sets[0].weight = log.plannedWeight = 10;
      if (kind === "rir") log.sets[0].rir = null;
      const p = find(alternating, "squash-1", [...sessions.slice(0,-1),last]);
      expect(p).toMatchObject({ready:false,exposed:{n:0},control:{n:0}});
    }
  });

  it("keeps the denominator at one per visit and distinguishes separate exercise slots", () => {
    const visits = sessions.map(s => {
      const log = s.exercises[0];
      const second = {...log, slotId:"second", group:"2", sets:[{...log.sets[0], reps:12}]};
      return {...s, queue:[...s.queue, {slotId:"second", setIndex:0}], exercises:[log,second]};
    });
    const result = patterns(visits, [...alternating, sport(6,"flexibility")], day(70), plan)
      .filter(p => p.key === "squash-1");
    expect(result[0].name).not.toBe(result[1].name);
    expect(result.map(p => [p.slotId,p.exposed.down,p.exposed.n])).toEqual([[slot.id,5,5],["second",0,5]]);
  });

  it("uses a personal median with ties in the lower group, no universal load threshold", () => {
    expect(find(alternating,"day-load")).toMatchObject({ready:true, median:360,exposed:{n:5,down:5},control:{n:5,down:0}});
    const tied = [...alternating, sport(13,"flexibility",4,60)];
    expect(find(tied,"day-load")).toMatchObject({ready:false,median:480,exposed:{n:0},control:{n:10}});
  });

  it("uses recorded daily sums for weekly peak share and excludes unrated or sparse weeks", () => {
    const e: LoadEntry[] = [sport(3,"step",5,60), sport(3,"flexibility",5,20), sport(6,"squash",5,40)];
    expect(find(e,"week-share").median).toBeNull(); // Prior gym lacks RPE.
    const rating: LoadEntry = {kind:"gym", id:sessions[0].id, minutes:60,rpe:4};
    const p = find([...e,rating],"week-share");
    expect(p.median).toBeCloseTo(400 / 840);
    expect(p.control.cases[0].rows).toHaveLength(4);
    expect(find([rating,e[0]],"week-share").median).toBeNull();
  });

  it("compares only the named combination with its base activity, excluding a third kind", () => {
    const e = [sport(5), sport(6,"step"), sport(12),sport(13,"flexibility"),sport(19),sport(26,"step"),sport(27,"flexibility")];
    expect(find(e,"squash-step")).toMatchObject({exposed:{n:1,down:1}, control:{n:1}});
    expect(find(e,"squash-flexibility")).toMatchObject({exposed:{n:1,down:0},control:{n:1}});
    expect(find(e,"step-flexibility").exposed.n).toBe(1);
    expect(find([...e,sport(6,"flexibility")],"squash-step").exposed.n).toBe(0);
  });

  it("omits manual exercises, active sessions and intervals crossing the start of the 26-week window", () => {
    const manual = sessions.map(s => ({...s, exercises:s.exercises.map(l => ({...l, contentKey:"db:manual:cooldown"}))}));
    expect(patterns(manual, alternating, day(70), plan)).toEqual([]);
    const active = visit(71,12);
    active.status = "active";
    expect(find(alternating, "squash-1", [...sessions, active], day(71))).toEqual(find(alternating));
    const short = [visit(0,14), visit(4,12)];
    const rating: LoadEntry = {kind:"gym", id:short[0].id, minutes:60,rpe:4};
    const entries = [rating, sport(1), sport(2,"step")];
    expect(find(entries, "week-share", short, day(181)).median).toBeNull();
    expect(find(entries, "week-share", short, day(178)).median).not.toBeNull();
  });

  it("counts one event just once when two qualifying lag windows overlap", () => {
    const visits = [visit(0,14),visit(7,13),visit(8,12)];
    const e = [sport(5)];
    const p = find(e, "squash-2-3", visits);
    expect(p.exposed.cases.map(c => c.date)).toEqual([day(7)]);
  });
});
