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
  return reps.map((rep, i) => ({
    reps: rep,
    rir: Array.isArray(rir) ? rir[i] : rir,
    weight,
  }));
}

const base = {
  mode: "weight" as const,
  repMin: 12,
  repMax: 15,
  repsAreMax: false,
  weight: 25,
  increment: 2.5,
  prior: [],
};

describe("double progression", () => {
  it("increases when every set hits the top with RIR at least 1", () => {
    const d = decide({ ...base, sets: sets([15, 15, 15], 2, 25) });
    expect(d.tag).toBe("increase");
    expect(d.nextWeight).toBe(27.5);
    expect(d.suggestReduce).toBe(false);
    expect(d.nextRepMin).toBe(12);
    expect(d.reason).toMatch(/нижней границы/);
  });

  it("treats RIR 4 as enough reserve to progress", () => {
    const d = decide({ ...base, sets: sets([15, 16, 15], 4, 25) });
    expect(d.tag).toBe("increase");
    expect(d.nextWeight).toBe(27.5);
  });

  it("keeps the weight when sets land inside the range", () => {
    const d = decide({ ...base, sets: sets([13, 14, 15], 2, 25) });
    expect(d.tag).toBe("keep");
    expect(d.nextWeight).toBe(25);
  });

  it("consolidates at the bottom of the range", () => {
    const d = decide({ ...base, sets: sets([12, 12, 12], 2, 25) });
    expect(d.tag).toBe("consolidate");
    expect(d.nextWeight).toBe(25);
  });

  it("does not increase when the top is hit with RIR 0", () => {
    const d = decide({ ...base, sets: sets([15, 15, 15], 0, 25) });
    expect(d.tag).toBe("consolidate");
    expect(d.nextWeight).toBe(25);
  });

  it("consolidates a single miss and waits for a second one", () => {
    const d = decide({ ...base, sets: sets([10, 11, 12], 2, 25) });
    expect(d.tag).toBe("consolidate");
    expect(d.suggestReduce).toBe(false);
    expect(d.missedBottom).toBe(true);
    expect(d.nextWeight).toBe(25);
  });

  it("suggests about 10% off after two missed bottoms", () => {
    const d = decide({
      ...base,
      prior: [{ weight: 25, minReps: 10, missedBottom: true }],
      sets: sets([11, 11, 12], 1, 25),
    });
    expect(d.suggestReduce).toBe(true);
    expect(d.tag).toBe("consolidate");
    expect(d.nextWeight).toBe(22.5);
  });

  it("suggests a cut when three sessions make no progress", () => {
    const d = decide({
      ...base,
      prior: [
        { weight: 25, minReps: 13, missedBottom: false },
        { weight: 25, minReps: 13, missedBottom: false },
      ],
      sets: sets([13, 13, 13], 2, 25),
    });
    expect(d.suggestReduce).toBe(true);
    expect(d.nextWeight).toBe(22.5);
  });

  it("does not call a stall if reps climbed inside the window", () => {
    const d = decide({
      ...base,
      prior: [
        { weight: 25, minReps: 12, missedBottom: false },
        { weight: 25, minReps: 14, missedBottom: false },
      ],
      sets: sets([13, 14, 14], 2, 25),
    });
    expect(d.suggestReduce).toBe(false);
    expect(d.tag).toBe("keep");
  });

  it("establishes a weight, then steps up from what was lifted", () => {
    const d = decide({
      ...base,
      weight: null,
      repMin: 8,
      repMax: 12,
      increment: 2.5,
      sets: sets([12, 12, 12], 2, 20),
    });
    expect(d.tag).toBe("increase");
    expect(d.nextWeight).toBe(22.5);
  });
});

describe("assisted and bodyweight", () => {
  it("lowers the gravitron stack when the set is owned", () => {
    const d = decide({
      mode: "assisted",
      repMin: 8,
      repMax: 12,
      repsAreMax: false,
      weight: 49.5,
      increment: 2.5,
      prior: [],
      sets: sets([12, 12, 12], 2, 49.5),
    });
    expect(d.tag).toBe("increase");
    expect(d.nextWeight).toBe(47);
  });

  it("stops at zero assistance", () => {
    const d = decide({
      mode: "assisted",
      repMin: 8,
      repMax: 12,
      repsAreMax: false,
      weight: 2.5,
      increment: 2.5,
      prior: [],
      sets: sets([12, 12, 12], 2, 2.5),
    });
    expect(d.nextWeight).toBe(0);
  });

  it("adds assistance after two misses", () => {
    const d = decide({
      mode: "assisted",
      repMin: 8,
      repMax: 12,
      repsAreMax: false,
      weight: 40,
      increment: 2.5,
      prior: [{ weight: 40, minReps: 6, missedBottom: true }],
      sets: sets([6, 6, 7], 1, 40),
    });
    expect(d.suggestReduce).toBe(true);
    expect(d.nextWeight).toBeGreaterThan(40);
  });

  it("keeps bodyweight max work as reps until the threshold", () => {
    const d = decide({
      mode: "bodyweight",
      repMin: 0,
      repMax: 0,
      repsAreMax: true,
      weight: null,
      increment: 2.5,
      prior: [{ weight: null, minReps: 10, missedBottom: false }],
      sets: sets([12, 12, 12], 2, null),
    });
    expect(d.tag).toBe("keep");
    expect(d.suggestAddWeight).toBe(false);
    expect(d.nextWeight).toBeNull();
  });

  it("suggests adding weight once max reps are high with reserve", () => {
    const d = decide({
      mode: "bodyweight",
      repMin: 0,
      repMax: 0,
      repsAreMax: true,
      weight: null,
      increment: 2.5,
      prior: [],
      sets: sets([16, 16, 16], 2, null),
    });
    expect(d.tag).toBe("increase");
    expect(d.suggestAddWeight).toBe(true);
    expect(d.addWeightTo).toBe(2.5);
    expect(d.nextWeight).toBeNull();
  });

  it("consolidates bodyweight work done with no reserve", () => {
    const d = decide({
      mode: "bodyweight",
      repMin: 0,
      repMax: 0,
      repsAreMax: true,
      weight: null,
      increment: 2.5,
      prior: [{ weight: null, minReps: 12, missedBottom: false }],
      sets: sets([12, 12, 12], 0, null),
    });
    expect(d.tag).toBe("consolidate");
    expect(d.suggestAddWeight).toBe(false);
  });

  it("shifts a time range up, and shortens it after two misses", () => {
    const up = decide({
      mode: "time",
      repMin: 30,
      repMax: 45,
      repsAreMax: false,
      weight: null,
      increment: 5,
      prior: [],
      sets: sets([45, 45, 45], 2, null),
    });
    expect(up.tag).toBe("increase");
    expect(up.nextRepMin).toBe(35);
    expect(up.nextRepMax).toBe(50);

    const down = decide({
      mode: "time",
      repMin: 30,
      repMax: 45,
      repsAreMax: false,
      weight: null,
      increment: 5,
      prior: [{ weight: null, minReps: 20, missedBottom: true }],
      sets: sets([20, 22, 25], 1, null),
    });
    expect(down.suggestReduce).toBe(true);
    expect(down.nextRepMin).toBe(25);
    expect(down.nextRepMax).toBe(40);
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

  it("writes the next hammer weight onto the plan", () => {
    const program = tiny("weight");
    const session = createSession(program, "w1", "s1", 10);
    session.exercises[0].sets = [0, 1, 2].map(() => ({
      weight: 25,
      reps: 15,
      rir: 2,
      left: { reps: null, rir: null },
      right: { reps: null, rir: null },
    }));
    const result = finishSessionWithHistory(session, program, [], [], 20);
    expect(result.program.workouts[0].slots[0].weight).toBe(27.5);
    expect(result.program.workouts[0].slots[0].coachTag).toBe("increase");
    expect(result.program.nextIndex).toBe(0);
    expect(result.session.status).toBe("done");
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
