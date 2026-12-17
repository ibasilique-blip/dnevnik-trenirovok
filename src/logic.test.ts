import { describe, expect, it } from "vitest";
import { createSeedProgram } from "./seed";
import { CATALOG, mediaFor } from "./catalog";
import { DRAWN_MUSCLES } from "./anatomy";
import { ALL_MUSCLES } from "./types";
import {
  addStep,
  buildQueue,
  createSession,
  decide,
  deloadSets,
  deloadWeight,
  priorFromLog,
  recomputeEditedSession,
  priorsForSlot,
  epley,
  finishSessionWithHistory,
  formatNum,
  nudge,
  parseBackup,
  parseDecimal,
  performanceSets,
  toBackup,
  type PerfSet,
} from "./logic";
import type { Program } from "./types";

function sets(reps: number[], rir: number[] | number, weight: number | null): PerfSet[] {
  return reps.map((rep, i) => ({ reps: rep, rir: Array.isArray(rir) ? rir[i] : rir, weight }));
}
function logged(weight: number | null, reps: number, rir: number) {
  return Array.from({ length: 3 }, () => ({ weight, reps, rir, left: { reps: null, rir: null }, right: { reps: null, rir: null } }));
}
const base = { mode: "weight" as const, repMin: 12, repMax: 15, repsAreMax: false, weight: 25, increment: 2.5, expectedSets: 3, techniqueStable: true, prior: [] };
// Build real historical evidence using the same log parser as production.
function prior(input: Parameters<typeof decide>[0]) {
  const log = { loadMode: input.mode, repMin: input.repMin, repMax: input.repMax, repsAreMax: input.repsAreMax, plannedWeight: input.weight, increment: input.increment, unilateral: false, contentKey: null, techniqueStable: input.techniqueStable, deloadSkipped: false,
    sets: input.sets.map((s) => ({ ...s, left: { reps: null, rir: null }, right: { reps: null, rir: null } })) } as import("./types").ExerciseLog;
  return priorFromLog(log, input.expectedSets, input.deload);
}
const good = { ...base, sets: sets([15, 15, 15], 2, 25) };

describe("double progression", () => {
  it("holds after the first success; adds one step after the second", () => {
    expect(decide(good)).toMatchObject({ tag: "keep", nextWeight: 25 });
    expect(decide({ ...good, prior: [prior(good)] })).toMatchObject({ tag: "increase", nextWeight: 27.5, nextRepMin: 12 });
  });
  it("accepts RIR 4 but not RIR 1 on either session", () => {
    const high = { ...good, sets: sets([15, 16, 15], 4, 25) };
    const low = { ...good, sets: sets([15, 15, 15], [2, 1, 2], 25) };
    expect(decide({ ...high, prior: [prior(good)] }).nextWeight).toBe(27.5);
    expect(decide({ ...low, prior: [prior(good)] }).nextWeight).toBe(25);
    expect(decide({ ...good, prior: [prior(low)] }).nextWeight).toBe(25);
  });
  it("requires explicit technique confirmation on both sessions", () => {
    for (const techniqueStable of [undefined, false]) {
      const unconfirmed = { ...good, techniqueStable };
      expect(decide({ ...unconfirmed, prior: [prior(good)] }).nextWeight).toBe(25);
      expect(decide({ ...good, prior: [prior(unconfirmed)] }).nextWeight).toBe(25);
    }
  });
  it("does not credit legacy summary flags, even for high reps", () => {
    expect(decide({ ...good, prior: [{ weight: 25, minReps: 15, missedBottom: false }] }).nextWeight).toBe(25);
  });
  it("holds partial sets, mixed weights, missing load, and changed prescriptions", () => {
    const partial = { ...good, sets: good.sets.slice(0, 2) };
    const mixed = { ...good, sets: [...good.sets.slice(0, 2), { ...good.sets[2], weight: 20 }] };
    const missing = { ...good, sets: sets([15, 15, 15], 2, null) };
    const changed = { ...good, weight: 20, sets: sets([15, 15, 15], 2, 20) };
    const otherRange = { ...good, repMin: 10 };
    for (const input of [partial, mixed, missing]) {
      expect(decide({ ...input, prior: [prior(good)] })).toMatchObject({ nextWeight: 25, suggestReduce: false });
      expect(decide({ ...good, prior: [prior(good), prior(input)] }).nextWeight).toBe(25);
    }
    for (const input of [changed, otherRange]) expect(decide({ ...good, prior: [prior(input)] }).nextWeight).toBe(25);
  });
  it("does not count missing RIR or missing unilateral sides", () => {
    const one = { weight: 25, reps: null, rir: null, left: { reps: 15, rir: 3 }, right: { reps: null, rir: null } };
    expect(performanceSets({ unilateral: true, sets: [one] })).toEqual([]);
    expect(performanceSets({ unilateral: true, sets: [{ ...one, right: { reps: 15, rir: null } }] })).toEqual([]);
    expect(performanceSets({ unilateral: true, sets: [{ ...one, right: { reps: 12, rir: 1 } }] })).toEqual([{ reps: 12, rir: 1, weight: 25 }]);
    expect(performanceSets({ unilateral: false, sets: [{ ...one, reps: 15 }] })).toEqual([]);
  });
  it("keeps in-range work and consolidates bottom or RIR zero", () => {
    expect(decide({ ...good, sets: sets([13, 14, 15], 2, 25) }).tag).toBe("keep");
    expect(decide({ ...good, sets: sets([12, 12, 12], 2, 25) }).tag).toBe("consolidate");
    expect(decide({ ...good, sets: sets([15, 15, 15], 0, 25) }).tag).toBe("consolidate");
  });
  it("reduces after two comparable misses, not after one or across a weight change", () => {
    const miss = { ...good, sets: sets([10, 11, 12], 1, 25) };
    expect(decide(miss)).toMatchObject({ missedBottom: true, suggestReduce: false, nextWeight: 25 });
    expect(decide({ ...miss, prior: [prior(miss)] })).toMatchObject({ suggestReduce: true, nextWeight: 22.5 });
    expect(decide({ ...miss, prior: [prior({ ...miss, weight: 20, sets: sets([10, 11, 12], 1, 20) })] }).suggestReduce).toBe(false);
  });
  it("reduces after a genuine three-session plateau but not at the top or after an increase in reps", () => {
    const flat = { ...good, sets: sets([13, 13, 13], 2, 25) };
    expect(decide({ ...flat, prior: [prior(flat), prior(flat)] }).nextWeight).toBe(22.5);
    expect(decide({ ...flat, prior: [prior(flat), prior({ ...flat, sets: sets([14, 14, 14], 2, 25) })] }).suggestReduce).toBe(false);
    const topLowRir = { ...good, sets: sets([15, 15, 15], 1, 25) };
    expect(decide({ ...topLowRir, prior: [prior(topLowRir), prior(topLowRir)] }).suggestReduce).toBe(false);
  });
  it("does not invent a weight or a step", () => {
    expect(decide({ ...good, weight: null }).nextWeight).toBeNull();
    expect(decide({ ...good, increment: 0, prior: [prior(good)] }).nextWeight).toBe(25);
  });
});

describe("assisted, bodyweight, time and deload", () => {
  const assisted = { ...base, mode: "assisted" as const, weight: 49.5, sets: sets([15, 15, 15], 2, 49.5) };
  it("reduces assistance by one step only after two successes", () => {
    expect(decide(assisted).nextWeight).toBe(49.5);
    expect(decide({ ...assisted, prior: [prior(assisted)] }).nextWeight).toBe(47);
    const low = { ...assisted, weight: 1, sets: sets([15, 15, 15], 2, 1) };
    expect(decide({ ...low, prior: [prior(low)] }).nextWeight).toBe(0);
    const zero = { ...low, weight: 0, sets: sets([15, 15, 15], 2, 0) };
    expect(decide({ ...zero, prior: [prior(zero)] })).toMatchObject({ tag: "keep", nextWeight: 0 });
    const miss = { ...assisted, sets: sets([10, 10, 10], 1, 49.5) };
    expect(decide({ ...miss, prior: [prior(miss)] }).nextWeight).toBeGreaterThan(49.5);
  });
  it("uses the same rule for max and fixed-range bodyweight work; extra weight is opt-in", () => {
    const body = { ...base, mode: "bodyweight" as const, weight: null, sets: sets([16, 16, 16], 2, null) };
    for (const input of [body, { ...body, repMin: 0, repMax: 0, repsAreMax: true }]) {
      expect(decide(input).suggestAddWeight).toBe(false);
      expect(decide({ ...input, prior: [prior(input)] })).toMatchObject({ suggestAddWeight: true, addWeightTo: 2.5, nextWeight: null });
    }
    const zero = { ...body, weight: 0, sets: sets([16, 16, 16], 2, 0) };
    expect(decide({ ...zero, prior: [prior(body)] }).suggestAddWeight).toBe(true);
    const weighted = { ...body, weight: 5, sets: sets([15, 15, 15], 2, 5) };
    expect(decide({ ...weighted, prior: [prior(weighted)] }).nextWeight).toBe(7.5);
  });
  it("increases time after two successes and shortens it after two misses", () => {
    const time = { ...base, mode: "time" as const, weight: null, repMin: 30, repMax: 45, sets: sets([45, 45, 45], 2, null) };
    expect(decide(time).nextRepMax).toBe(45);
    expect(decide({ ...time, prior: [prior(time)] })).toMatchObject({ nextRepMin: 35, nextRepMax: 50 });
    const miss = { ...time, sets: sets([20, 22, 25], 1, null) };
    expect(decide({ ...miss, prior: [prior(miss)] })).toMatchObject({ nextRepMin: 25, nextRepMax: 40, suggestReduce: true });
  });
  it("deload never changes normal plan or credits a success", () => {
    const deload = { ...good, deload: true };
    expect(decide({ ...deload, prior: [prior(good)] })).toMatchObject({ nextWeight: 25, suggestReduce: false, suggestAddWeight: false });
    expect(decide({ ...good, prior: [prior(good), prior(deload)] }).nextWeight).toBe(25);
    expect(deloadWeight(50, 0.9, 2.5, "weight")).toBe(45);
    expect(deloadWeight(50, 0.9, 2.5, "assisted")).toBe(55);
    expect(deloadWeight(0, 0.9, 2.5, "assisted")).toBe(2.5);
    expect(deloadWeight(null, 0.9, 2.5, "bodyweight")).toBeNull();
  });
});

describe("helpers", () => {
  it("rounds steps without snapping an off-grid weight onto the wrong plate", () => {
    expect(addStep(49.5, -2.5)).toBe(47);
    expect(addStep(2.5, 1.25)).toBe(3.75);
    expect(nudge(25, -1, 2.5)).toBe(22.5);
    expect(nudge(2.5, -1, 1.25)).toBe(1.25);
    expect(nudge(49.5, 1, 2.5)).toBeGreaterThan(49.5);
  });

  it("parses a Russian decimal comma", () => {
    expect(parseDecimal("2,5")).toBe(2.5);
    expect(parseDecimal(" 14.5 ")).toBe(14.5);
    expect(parseDecimal("")).toBeNull();
    expect(formatNum(2.5)).toBe("2.5");
  });

  it("estimates 1RM with Epley", () => {
    expect(epley(100, 10)).toBe(133.3);
    expect(epley(100, 1)).toBe(100);
  });

  it("cuts deload sets by about 40% and never to zero", () => {
    expect(deloadSets(3)).toBe(2);
    expect(deloadSets(1)).toBe(1);
  });

  it("alternates a superset and keeps left/right inside one step", () => {
    expect(
      buildQueue([
        { id: "a", group: "2", sets: 2 },
        { id: "b", group: "2", sets: 2 },
        { id: "c", group: "3", sets: 1 },
      ]),
    ).toEqual([
      { slotId: "a", setIndex: 0 },
      { slotId: "b", setIndex: 0 },
      { slotId: "a", setIndex: 1 },
      { slotId: "b", setIndex: 1 },
      { slotId: "c", setIndex: 0 },
    ]);
  });

  it("progresses a unilateral exercise from the weaker side", () => {
    const log = {
      unilateral: true,
      sets: [
        {
          weight: 12,
          reps: null,
          rir: null,
          left: { reps: 8, rir: 1 },
          right: { reps: 12, rir: 2 },
        },
      ],
    };
    expect(performanceSets(log)[0]).toMatchObject({ reps: 8, rir: 1, weight: 12 });
    const d = decide({
      mode: "weight",
      repMin: 8,
      repMax: 12,
      repsAreMax: false,
      weight: 12,
      increment: 2.5,
      prior: [],
      sets: performanceSets(log),
    });
    expect(d.tag).toBe("consolidate");
    expect(d.nextWeight).toBe(12);
  });

  it("round-trips a backup", () => {
    const program = createSeedProgram(1);
    const raw = JSON.parse(JSON.stringify(toBackup(program, [])));
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.program.workouts).toHaveLength(4);
      expect(parsed.data.sessions).toEqual([]);
    }
    expect(parseBackup({ version: 2 }).ok).toBe(false);
    expect(parseBackup(null).ok).toBe(false);
  });
});

describe("seed program", () => {
  const program = createSeedProgram(1);

  it("loads four rotating workouts and the trial library", () => {
    expect(program.workouts.map((w) => w.slots.length)).toEqual([7, 8, 7, 7]);
    expect(program.library).toHaveLength(6);
    expect(program.nextIndex).toBe(0);
    expect(program.restSeconds).toBe(90);
  });

  it("keeps the coach's weights, tags, and the pulldown note", () => {
    const hammer = program.workouts[0].slots.find((s) => s.id === "t1-2a");
    expect(hammer).toMatchObject({ weight: 25, sets: 3, repMin: 12, repMax: 15, coachTag: "keep" });
    const grav = program.workouts[3].slots.find((s) => s.id === "t4-2a");
    expect(grav).toMatchObject({ loadMode: "assisted", weight: 49.5, unilateral: false });
    const pull = program.workouts[2].slots.find((s) => s.id === "t3-3");
    expect(pull).toMatchObject({ weight: 47, weightNote: "47/28.5" });
    const fresh = program.workouts[1].slots.find((s) => s.id === "t2-2a");
    expect(fresh?.weight).toBeNull();
    expect(fresh?.coachTag).toBeNull();
    const crunch = program.workouts[3].slots.find((s) => s.id === "t4-2b");
    expect(crunch).toMatchObject({ loadMode: "bodyweight", repsAreMax: true, needsVideo: false });
    expect(program.workouts[0].slots[0]).toMatchObject({ unilateral: true, weight: 2.5, needsVideo: false });
  });

  it("points every programmed exercise at muscles and technique", () => {
    const keys = [
      ...program.workouts.flatMap((w) => w.slots.map((s) => s.contentKey)),
      ...program.library.map((item) => item.contentKey),
    ];
    for (const key of keys) {
      expect(key, key ?? "empty key").toBeTruthy();
      const entry = CATALOG[key!];
      expect(entry, key!).toBeTruthy();
      expect(entry.muscles.primary.length).toBeGreaterThan(0);
      expect(entry.technique.steps.length).toBeGreaterThanOrEqual(3);
      expect(entry.technique.steps.length).toBeLessThanOrEqual(6);
      expect(entry.technique.setup.length).toBeGreaterThan(20);
      expect(entry.technique.breathing.length).toBeGreaterThan(8);
      expect(entry.technique.variant.length).toBeGreaterThan(8);
      expect(entry.technique.mistakes.length).toBeGreaterThanOrEqual(2);
      expect(entry.technique.cues.length).toBeGreaterThanOrEqual(2);
      for (const id of [...entry.muscles.primary, ...entry.muscles.secondary]) {
        expect(ALL_MUSCLES).toContain(id);
        expect(DRAWN_MUSCLES).toContain(id);
      }
    }
  });

  it("hides empty media and serves catalog clips from the public base", () => {
    const base = import.meta.env.BASE_URL;
    expect(mediaFor(null)).toBeNull();
    expect(mediaFor("nope")).toBeNull();
    expect(mediaFor("ext-rot", { "ext-rot": { ...CATALOG["ext-rot"], media: { equipment: "  " } } })).toBeNull();

    const goblet = mediaFor("goblet");
    expect(goblet?.video).toBe(`${base}media/goblet/loop.mp4`);
    expect(goblet?.poster).toBe(`${base}media/goblet/poster.jpg`);
    expect(goblet?.stills).toBeUndefined();
    expect(goblet?.equipment).toBe(`${base}media/equipment/dumbbell.jpg`);
    expect(goblet?.equipmentName).toBe("Гантель");

    const rotation = mediaFor("ext-rot");
    expect(rotation?.video).toBeUndefined();
    expect(rotation?.stills).toEqual([`${base}media/ext-rot/start.jpg`, `${base}media/ext-rot/end.jpg`]);
    expect(rotation?.equipmentName).toBe("Кроссовер");

    const wrist = mediaFor("wrist-flex");
    expect(wrist?.video).toBeUndefined();
    expect(wrist?.stills).toBeUndefined();
    expect(wrist?.equipment).toBe(`${base}media/equipment/bench-dumbbells.jpg`);

    const entries = Object.values(CATALOG).map((entry) => entry.media);
    expect(entries.filter((media) => media?.video)).toHaveLength(16);
    expect(entries.filter((media) => !media?.video && media?.stills)).toHaveLength(9);
    expect(entries.filter((media) => !media?.video && !media?.stills && media?.equipment)).toHaveLength(7);
  });
});

describe("finish session wiring", () => {
  function tiny(mode: Program["workouts"][0]["slots"][0]["loadMode"], extra: Partial<Program["workouts"][0]["slots"][0]> = {}): Program {
    const program = createSeedProgram(1);
    program.workouts = [
      {
        id: "w1",
        name: "Тренировка 1",
        slots: [
          {
            ...program.workouts[0].slots[0],
            id: "x",
            loadMode: mode,
            sets: 3,
            repMin: mode === "bodyweight" ? 0 : 12,
            repMax: mode === "bodyweight" ? 0 : 15,
            repsAreMax: mode === "bodyweight",
            weight: mode === "assisted" ? 49.5 : mode === "bodyweight" ? null : 25,
            seedWeight: mode === "assisted" ? 49.5 : mode === "bodyweight" ? null : 25,
            increment: 2.5,
            unilateral: false,
            ...extra,
          },
        ],
      },
    ];
    program.nextIndex = 0;
    return program;
  }

  it("writes the next weight only after two confirmed sessions", () => {
    const program = tiny("weight");
    const a = createSession(program, "w1", "s1", 10);
    a.exercises[0].sets = logged(25, 15, 2);
    a.exercises[0].techniqueStable = true;
    const first = finishSessionWithHistory(a, program, [], [], 20);
    expect(first.program.workouts[0].slots[0].weight).toBe(25);
    const b = createSession(first.program, "w1", "s2", 30);
    b.exercises[0].sets = logged(25, 15, 2);
    b.exercises[0].techniqueStable = true;
    const second = finishSessionWithHistory(b, first.program, [first.session], [], 40);
    expect(second.program.workouts[0].slots[0].weight).toBe(27.5);
    expect(second.program.workouts[0].slots[0].seedWeight).toBe(25);
    expect(first.session.exercises[0].appliedWeight).toBe(25);
  });
  it("does not alter a prescription for a partial or deload session", () => {
    const program = tiny("weight");
    const a = createSession(program, "w1", "s1", 10);
    a.exercises[0].sets[0] = logged(25, 15, 2)[0];
    a.exercises[0].techniqueStable = true;
    const partial = finishSessionWithHistory(a, program, [], [], 20);
    expect(partial.program.workouts[0].slots[0]).toEqual(program.workouts[0].slots[0]);
    expect(partial.session.exercises[0].sets).toEqual(a.exercises[0].sets);
    const assisted = tiny("assisted");
    assisted.deload = { sessionsLeft: 1, setFactor: 0.6, weightFactor: 0.9 };
    const d = createSession(assisted, "w1", "d", 30);
    expect(d.exercises[0].plannedWeight).toBeGreaterThan(49.5);
    const result = finishSessionWithHistory(d, assisted, [], [], 40);
    expect(result.program.workouts[0].slots[0]).toEqual(assisted.workouts[0].slots[0]);
  });

  it("keeps the existing applied plan on history edits and clears invalidated technique", () => {
    const program = tiny("weight");
    const a = createSession(program, "w1", "s1", 10);
    a.exercises[0].sets = logged(25, 15, 2);
    a.exercises[0].techniqueStable = true;
    const first = finishSessionWithHistory(a, program, [], [{ slotId: "x", weight: 30 }], 20);
    const draft = structuredClone(first.session);
    draft.exercises[0].sets[0].reps = 14;
    const edited = recomputeEditedSession(draft, [first.session], first.program);
    expect(edited.program).toBe(first.program);
    expect(edited.session.exercises[0]).toMatchObject({ appliedWeight: 30, techniqueStable: false, manualWeightOverride: true });
    expect(first.session.exercises[0].sets[0].reps).toBe(15);
    expect(priorsForSlot([edited.session], "x", 30)[0].qualified).toBe(false);
  });
  it("does not double-count the same session and keeps manual plan edits", () => {
    const program = tiny("weight");
    const a = createSession(program, "w1", "s1", 10);
    a.exercises[0].sets = logged(25, 15, 2);
    a.exercises[0].techniqueStable = true;
    const first = finishSessionWithHistory(a, program, [], [], 20);
    expect(priorsForSlot([first.session, first.session], "x", 30)).toHaveLength(1);
    const b = createSession(first.program, "w1", "s2", 30);
    b.exercises[0].sets = logged(25, 15, 2);
    b.exercises[0].techniqueStable = true;
    const slot = first.program.workouts[0].slots[0];
    slot.weight = 32.5;
    slot.planEditedAt = 35;
    const second = finishSessionWithHistory(b, first.program, [first.session], [], 40);
    expect(second.program.workouts[0].slots[0]).toEqual(slot);
  });
  it("keeps an override the user typed on the review screen", () => {
    const program = tiny("weight");
    const session = createSession(program, "w1", "s1", 10);
    session.exercises[0].sets = [0, 1, 2].map(() => ({
      weight: 25,
      reps: 15,
      rir: 2,
      left: { reps: null, rir: null },
      right: { reps: null, rir: null },
    }));
    const result = finishSessionWithHistory(session, program, [], [{ slotId: "x", weight: 30 }], 20);
    expect(result.program.workouts[0].slots[0].weight).toBe(30);
  });
});
