import { describe, expect, it } from "vitest";
import { createSeedProgram } from "./seed";
import { addTrial, buildIndex, canAdd, emptyFilters, entries, filterIndex, references, validPrescription } from "./directory";
import { completeLog, createSession, finishSessionWithHistory, manualEntry, parseBackup, toBackup } from "./logic";
import { ALL_MUSCLES } from "./types";
import { DRAWN_MUSCLES } from "./anatomy";
import { rows } from "./exercise-data";

const base = createSeedProgram(1);
const all = entries(base);
const index = buildIndex(all);
const planned = new Set(base.workouts.flatMap(w => w.slots.map(s => s.contentKey)));
const lookup = (query: string) => filterIndex(index, { ...emptyFilters, query }, planned);
const press = references.get("db:Barbell_Bench_Press_-_Medium_Grip")!;
const drill = lookup("ghosting")[0];
const p = { sets: 2, min: 8, max: 12, weight: 15, increment: 1.25, maxOnly: false };

describe("offline exercise directory", () => {
  it("keeps each reference distinct, translated and available on the muscle figure", () => {
    expect(references.size).toBe(rows.length);
    expect(all).toHaveLength(894);
    expect(new Set(all.map(x => x.id)).size).toBe(all.length);
    expect(new Set(all.map(x => x.name.toLowerCase())).size).toBe(all.length);
    for (const item of references.values()) {
      expect(item.cue.length, item.id).toBeGreaterThan(42);
      expect(item.name, item.id).toMatch(/[а-яё]/i);
      const ids = [...item.map.primary, ...item.map.secondary];
      expect(item.map.primary.length).toBeGreaterThan(0);
      expect(new Set(ids).size, item.id).toBe(ids.length);
      for (const id of ids) {
        expect(ALL_MUSCLES).toContain(id);
        expect(DRAWN_MUSCLES).toContain(id);
      }
    }
  });
  it("retains the original trials, demonstrations and prescribed variants", () => {
    expect(all.filter(i => i.trial).map(i => i.id)).toEqual(base.library.map(i => i.id));
    expect(all.filter(i => i.visual)).toHaveLength(25);
    expect(all.filter(i => planned.has(i.contentKey))).toHaveLength(26);
    expect(all.find(i => i.contentKey === "gravitron")?.mode).toBe("assisted");
    expect(all.find(i => i.contentKey === "gravitron")?.preset?.weight).toBeNull();
  });
  it("supports Russian, ё, hyphenation, English, abbreviations and combined filters", () => {
    expect(lookup("ЖИМ, леЖа")).toContain(press);
    expect(lookup("жим лёжа")).toEqual(lookup("жим лежа"));
    expect(lookup("barbell bench press")).toContain(press);
    expect(lookup("RDL")[0].contentKey).toBe("rdl");
    expect(lookup("мертвый-жук")[0].contentKey).toBe("dead-bug");
    const results = filterIndex(index,{ ...emptyFilters, area:"Грудь", gear:"Штанга", kind:"Силовые" },planned);
    expect(results).toContain(press);
    expect(results.every(it => it.map.primary.includes("chest") && it.gear === "Штанга")).toBe(true);
    expect(lookup("несуществующеедвижение")).toHaveLength(0);
    expect(lookup("сквош")).toHaveLength(7);
  });
  it("does not migrate a backup or bulk-copy the directory into the user's diary", () => {
    const old = JSON.stringify(toBackup(base,[]));
    const parsed = parseBackup(JSON.parse(old));
    if (!parsed.ok) throw Error(parsed.error);
    expect(entries(parsed.data.program)).toHaveLength(all.length);
    expect(JSON.stringify(parsed.data)).toBe(old);
    expect(old).not.toContain(press.name);
  });
  it("appends a new slot with independent history and keeps existing tags, groups, weights and rotation", () => {
    const before = structuredClone(base);
    const changed = addTrial(base, "w1", press, p, "trial-1");
    const added = changed.workouts[0].slots.at(-1)!;
    expect(added).toMatchObject({id:"trial-1", trial:true, coachTag:null, weight:15, contentKey:press.contentKey, letter:"", muscleOverride:press.map});
    expect(added.muscleOverride).not.toBe(press.map);
    const result = parseBackup(JSON.parse(JSON.stringify(toBackup(changed,[]))));
    expect(result.ok && result.data.program).toEqual(changed);
    changed.workouts[0].slots.pop();
    expect(changed).toEqual(before);
    expect(base).toEqual(before);
  });
  it("rejects a duplicate, a missing target, bad input or changes to a running workout", () => {
    expect(canAdd(base,"w1",press,"w1")).toBe(false);
    expect(addTrial(base,"w1",press,p,"x","w1")).toBe(base);
    expect(addTrial(base,"bad",press,p,"x")).toBe(base);
    const added = addTrial(base,"w1",press,p,"x");
    expect(addTrial(added,"w1",press,p,"y")).toBe(added);
    for (const invalid of [{sets:0},{min:13},{max:0},{weight:-1},{increment:0},{min:0.5}])
      expect(validPrescription({...p,...invalid})).toBe(false);
  });
  it("records timed court drills without an invented RIR or a strength progression", () => {
    expect(drill.mode).toBe("time");
    const changed = addTrial(base,"w1",drill,{...p,min:30,max:30},"court");
    const session = createSession(changed,"w1","s1",20);
    const log = session.exercises.at(-1)!;
    expect(log.plannedWeight).toBeNull();
    expect(completeLog(session,log)).toBe(false);
    for (const set of log.sets) set.reps = 30;
    expect(completeLog(session,log)).toBe(true);
    const result = finishSessionWithHistory(session,changed,[],[],40);
    expect(result.program.workouts[0].slots.at(-1)).toEqual(changed.workouts[0].slots.at(-1));
    expect(result.session.exercises.at(-1)?.sets[0]).toMatchObject({reps:30,rir:null});
    expect(result.session.exercises.at(-1)?.tagAfter).toBeNull();
  });
  it("separates new trials and leaves manual drill duration and sets intact during a strength deload", () => {
    const changed = addTrial(base, "w1", drill, { ...p, sets: 4, min: 45, max: 45 }, "court");
    expect(entries(changed).filter(item => item.trial)).toHaveLength(7);
    expect(entries(base).filter(item => item.trial)).toHaveLength(6);
    const session = createSession({ ...changed, deload: { sessionsLeft: 1, setFactor: 0.6, weightFactor: 0.9 } }, "w1", "load");
    const manual = session.exercises.at(-1)!;
    expect(manual.sets.length).toBe(4);
    expect(manual.repMin).toBe(45);
    expect(session.deloadApplied).toBe(true);
  });
  it("keeps both sides required and the strength RIR rule intact", () => {
    const stretch = all.find(i => i.kind==="Гибкость" && i.sides)!;
    const changed = addTrial(addTrial(base,"w1",press,p,"bench"),"w1",stretch,p,"stretch");
    const session = createSession(changed,"w1","s2",30);
    const solo = session.exercises.at(-1)!, bench = session.exercises.at(-2)!;
    expect(manualEntry(solo.contentKey)).toBe(true);
    solo.sets.forEach(s => { s.left.reps = 10; });
    expect(completeLog(session,solo)).toBe(false);
    solo.sets.forEach(s => { s.right.reps = 10; });
    expect(completeLog(session,solo)).toBe(true);
    bench.sets.forEach(s => { s.reps = 12; });
    expect(completeLog(session,bench)).toBe(false);
  });
});
