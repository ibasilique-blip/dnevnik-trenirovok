import { describe, expect, it } from "vitest";
import { analyseSet } from "./live-advice";
import { blankSlot, createSession } from "./logic";
import { localDay, shiftDay } from "./load-week";
import { createSeedProgram } from "./seed";
import type { ExerciseSlot, LoadEntry, Session } from "./types";

const now = new Date(2026, 0, 1, 18).getTime();
const today = localDay(now);
const yesterday = shiftDay(today, -1);

function fixture(props: Partial<ExerciseSlot> = {}, pair = false, deload = false) {
  const program = createSeedProgram(1);
  const workout = program.workouts[0];
  const slot = { ...blankSlot("press", "1"), weight: 40, contentKey: "press", planEditedAt: null, ...props };
  workout.slots = [slot];
  if (pair) workout.slots.push({ ...slot, id: "row", contentKey: "row" });
  if (deload) program.deload = { setFactor: 0.6, weightFactor: 0.9, sessionsLeft: 2 };
  const session = createSession(program, workout.id, "now", now);
  const log = session.exercises[0];
  const result = (index: number, reps: number, rir: number, weight = log.plannedWeight) =>
    Object.assign(log.sets[index], { reps, rir, weight });
  const advise = (index = 0, history: Session[] = [], entries: LoadEntry[] = []) =>
    analyseSet(session, index, history, entries, program);
  const past = (reps = 10, rir = 2) => {
    const old = createSession(program, workout.id, "old", now - 7 * 86400000);
    old.status = "done";
    old.finishedAt = old.startedAt + 3600000;
    for (const set of old.exercises[0].sets) Object.assign(set, { reps, rir });
    return old;
  };
  return { program, session, log, result, advise, past, slot };
}

describe("between-set recommendations", () => {
  it("is quiet for normal work, partial entries, the last set, or an edited plan", () => {
    const f = fixture();
    expect(f.advise()).toBeNull();
    f.result(0, 10, 2);
    f.result(1, 9, 1);
    f.result(2, 5, 0);
    for (const i of [0, 1, 2, 3]) expect(f.advise(i)).toBeNull();
    f.result(0, 6, 0);
    f.slot.planEditedAt = now + 1;
    expect(f.advise()).toBeNull();
  });

  it("uses the configured increment, including the opposite sign for assistance", () => {
    const f = fixture();
    f.result(0, 6, 0);
    const original = structuredClone(f.session);
    expect(f.advise()).toMatchObject({ kind: "weight", value: 37.5 });
    expect(f.session).toEqual(original);
    const g = fixture({ loadMode: "assisted", weight: 30, increment: 5 });
    g.result(0, 6, 0);
    expect(g.advise()).toMatchObject({ kind: "weight", value: 35 });
    g.result(0, 6, 0, 25);
    expect(g.advise()?.kind).toBe("keep");
  });

  it("does not raise an already lowered actual weight, invent a step or prescribe negative kg", () => {
    const f = fixture();
    f.result(0, 6, 1, 30);
    expect(f.advise()?.value).toBe(27.5);
    f.result(0, 6, 1, 50);
    expect(f.advise()?.kind).toBe("keep");
    for (const props of [{ increment: 0 }, { weight: 2 }, { weight: null }]) {
      const g = fixture(props);
      g.result(0, 6, 0, props.weight ?? 40);
      expect(g.advise()?.kind).toBe("rest");
    }
  });

  it("offers one longer break for a hard opening, a drop in reps or a drop in reserve", () => {
    const f = fixture();
    f.result(0, 8, 0);
    expect(f.advise()).toMatchObject({ kind: "rest", value: 30 });
    f.result(0, 12, 3);
    f.result(1, 8, 1);
    expect(f.advise(1)?.reason).toContain("12 повт.");
    f.result(1, 12, 1);
    expect(f.advise(1)?.reason).toContain("запас");
    f.result(1, 12, 1, 45);
    expect(f.advise(1)).toBeNull();
    f.result(1, 12, 2);
    expect(f.advise(1)).toBeNull();
  });

  it("can stop this slot after two low-reserve misses, including after a weight correction", () => {
    const f = fixture();
    f.result(0, 6, 0);
    f.result(1, 6, 0);
    expect(f.advise(1)?.kind).toBe("stop");
    f.log.liveTarget = { from: 1, weight: 37.5 };
    f.result(1, 6, 0, 37.5);
    expect(f.advise(1)?.kind).toBe("stop");
    f.log.liveTarget = { from: 1, reps: 6 };
    f.result(1, 6, 0);
    expect(f.advise(1)).toBeNull();
  });

  it("keeps unilateral differences visible and needs both sides", () => {
    const f = fixture({ unilateral: true });
    const set = f.log.sets[0];
    set.left = { reps: 8, rir: 1 };
    expect(f.advise()).toBeNull();
    set.right = { reps: 11, rir: 3 };
    expect(f.advise()).toMatchObject({ kind: "target", value: 8, reason: "Слева 8 повт., справа 11 повт." });
    set.right.reps = 8;
    expect(f.advise()?.reason).toContain("Запас слева");
    for (const sideSet of f.log.sets.slice(0, 2)) {
      sideSet.left = { reps: 6, rir: 4 };
      sideSet.right = { reps: 10, rir: 0 };
    }
    expect(f.advise(1)?.kind).toBe("target");
  });

  it("compares actual repeats of the same slot independently of superset neighbors", () => {
    const f = fixture({}, true);
    f.result(0, 12, 3);
    Object.assign(f.session.exercises[1].sets[0], { reps: 8, rir: 2 });
    f.result(1, 8, 2);
    expect(f.advise(1)).toBeNull();
    expect(f.advise(2)?.kind).toBe("rest");
    f.result(2, 4, 0);
    expect(f.advise(4)).toBeNull();
  });

  it("uses reps or seconds, never kg, for unloaded exercises", () => {
    const f = fixture({ weight: null, loadMode: "bodyweight" });
    f.result(0, 6, 0);
    expect(f.advise()).toMatchObject({ kind: "target", value: 6 });
    const g = fixture({ weight: null, loadMode: "time", repMin: 30, repMax: 45 });
    g.result(0, 24, 1);
    expect(g.advise()).toMatchObject({ kind: "target", value: 24, action: "Цель · 24 с" });
    g.result(0, 0, 0);
    expect(g.advise()?.kind).toBe("rest");
  });

  it("does not invent a lower limit for max reps, or change deload and manual prescriptions", () => {
    const f = fixture({ weight: null, loadMode: "bodyweight", repsAreMax: true, repMin: 0, repMax: 0 });
    f.result(0, 10, 0);
    f.result(1, 6, 0);
    expect(f.advise()).toBeNull();
    expect(f.advise(1)?.kind).toBe("rest");
    const g = fixture({}, false, true);
    g.result(0, 6, 0);
    expect(g.advise()?.kind).toBe("rest");
    g.result(0, 16, 4);
    expect(g.advise()).toBeNull();
    const h = fixture({ contentKey: "db:manual:drill" });
    h.result(0, 5, 0);
    expect(h.advise()).toBeNull();
  });
});

describe("history and context", () => {
  it("recognizes unusually easy work without offering more kg or counting a success", () => {
    const f = fixture();
    f.result(0, 12, 4);
    expect(f.advise()).toBeNull();
    expect(f.advise(0, [f.past()])).toMatchObject({ kind: "keep" });
    f.result(0, 14, 4);
    expect(f.advise()?.kind).toBe("keep");
  });

  it("checks the corresponding prior set, requiring a full, comparable log", () => {
    const f = fixture();
    f.result(0, 10, 1);
    const old = f.past(10, 3);
    expect(f.advise(0, [old])?.kind).toBe("rest");
    for (const patch of [{ liveAdjusted: true }, { deloadSkipped: true }, { contentKey: "other" },
      { plannedWeight: 45 }, { repMin: 7 }, { sets: old.exercises[0].sets.slice(0, 1) }]) {
      expect(f.advise(0, [{ ...old, exercises: [{ ...old.exercises[0], ...patch }] }])).toBeNull();
    }
    expect(f.advise(0, [{ ...old, finishedAt: now + 1 }])).toBeNull();
    f.slot.planEditedAt = now - 1;
    expect(f.advise(0, [old])).toBeNull();
    f.slot.planEditedAt = null;
    f.result(0, 6, 1);
    expect(f.advise(0, [f.past(7, 1)])?.reason).toContain("Снова");
  });

  const tournament: LoadEntry = { id: "sport", kind: "squash", date: yesterday, minutes: 40, rpe: 9,
    event: { format: "tournament", durations: [20, null] } };

  it("never treats recorded sport or an optional wellness summary as proof of fatigue", () => {
    const f = fixture();
    const wellness = { day: today, summary: "Мало спал" };
    f.result(0, 10, 2);
    expect(analyseSet(f.session, 0, [], [tournament], f.program, wellness)).toBeNull();
    f.result(0, 6, 0);
    const baseline = f.advise();
    expect(f.advise(0, [], [tournament])).toEqual({ ...baseline, context: "31.12 · турнир по сквошу · RPE 9/10" });
    expect(analyseSet(f.session, 0, [], [], f.program, wellness)).toEqual({ ...baseline, context: wellness.summary });
    for (const shift of [-3, 1]) {
      expect(f.advise(0, [], [{ ...tournament, date: shiftDay(today, shift) }])).toEqual(baseline);
    }
  });

  it("uses civil days and existing gym links, ignoring missing RPE and future sessions", () => {
    const f = fixture();
    f.result(0, 8, 0);
    const old = { ...f.past(), finishedAt: now - 5000 };
    expect(f.advise(0, [old])?.context).toBe("01.01 · силовая");
    expect(f.advise(0, [old], [{ kind: "gym", id: old.id, minutes: 60, rpe: 8 }])?.context).toContain("8/10");
    expect(f.advise(0, [{ ...old, finishedAt: now + 1 }])?.context).toBeUndefined();
    const club: LoadEntry = { ...tournament, event: { format: "club", durations: [20, 20] } };
    expect(f.advise(0, [], [club])?.context).toContain("клубный день");
    for (const [kind, label] of [["step", "степ-аэробика"], ["flexibility", "гибкость"], ["squash", "сквош"]] as const) {
      expect(f.advise(0, [], [{ kind, id: "1", minutes: 40, rpe: 4, date: today }])?.context).toContain(label);
    }
  });
});

it("does not offer an adjustment equal to a fixed unilateral prescription", () => {
  const f = fixture({ unilateral: true, repMin: 10, repMax: 10 });
  f.log.sets[0].left = { reps: 10, rir: 2 };
  f.log.sets[0].right = { reps: 12, rir: 2 };
  expect(f.advise()?.kind).toBe("keep");
});
