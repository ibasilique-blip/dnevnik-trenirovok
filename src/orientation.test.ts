import { describe, expect, it } from "vitest";
import { addTrial, references } from "./directory";
import { createSession, libraryToSlot } from "./logic";
import { atStep, briefName, exercises, prescription, recorded, setProblem, sets, sideName, timerText } from "./orientation";
import { createSeedProgram } from "./seed";

const fresh = (workout = "w1") => createSession(createSeedProgram(1), workout, "test", 2);

describe("orientation during a workout", () => {
  it("resumes at the right superset round and previews the next slot without moving", () => {
    const s = fresh();
    s.cursor = 4;
    const restored = JSON.parse(JSON.stringify(s));
    const current = atStep(restored)!;
    expect(current.index).toBe(2);
    expect(current.log.contentKey).toBe("hammer-press");
    expect(current.set).toBe(restored.exercises[2].sets[1]);
    expect(atStep(restored, 5)?.step).toEqual({ slotId: "t1-2b", setIndex: 1 });
    expect(atStep(restored, 6)?.step).toEqual({ slotId: "t1-2a", setIndex: 2 });
    expect(restored).toEqual(s);
  });

  it("has no next step at the end or for a dangling reference", () => {
    const s = fresh();
    expect(atStep(s, -1)).toBeUndefined();
    expect(atStep(s, s.queue.length)).toBeUndefined();
    s.queue[0].setIndex = 42;
    expect(atStep(s)).toBeUndefined();
    s.queue[0] = { slotId: "removed", setIndex: 0 };
    expect(atStep(s)).toBeUndefined();
    expect(recorded(s)).toBe(0);
  });

  it("counts a unilateral set exactly once, only after both sides have reps and reserve", () => {
    const s = fresh();
    const { log, set } = atStep(s)!;
    expect(recorded(s)).toBe(0);
    expect(setProblem(log, set)).toContain("слева");
    set.left.reps = 12;
    expect(setProblem(log, set)).toMatch(/запас.*слева/);
    set.left.rir = 2;
    expect(setProblem(log, set)).toContain("справа");
    set.right.reps = 13;
    expect(setProblem(log, set)).toMatch(/запас.*справа/);
    expect(recorded(s)).toBe(0);
    set.right.rir = 0;
    expect(setProblem(log, set)).toBe("");
    expect(recorded(s)).toBe(1);
    set.left.reps = null;
    expect(recorded(s)).toBe(0);
  });

  it("counts valid bilateral entries independently of the cursor or planned weight", () => {
    const s = fresh("w2");
    s.cursor = 2;
    const { log, set } = atStep(s, 4)!; // Romanian deadlift
    expect(log.contentKey).toBe("rdl");
    set.reps = 13;
    expect(setProblem(log, set)).toContain("запас");
    set.rir = 2;
    expect(recorded(s)).toBe(1);
    for (const weight of [null, -1, Infinity, NaN]) {
      set.weight = weight;
      expect(setProblem(log, set)).toContain("вес");
      expect(recorded(s)).toBe(0);
    }
    set.weight = 37.5;
    expect(recorded(s)).toBe(1);
    set.reps = 12.5;
    expect(setProblem(log, set)).toContain("целым");
  });

  it("requires seconds but no invented reserve or load for a manual squash drill", () => {
    const program = addTrial(createSeedProgram(1), "w1", references.get("db:manual:court-t")!,
      { sets: 1, min: 30, max: 30, weight: null, increment: 5, maxOnly: false }, "court");
    const s = createSession(program, "w1", "test", 2);
    const { log, set } = atStep(s, s.queue.length - 1)!;
    expect(prescription(log)).toBe("30 с");
    expect(setProblem(log, set)).toContain("секунды");
    set.reps = 30;
    expect(setProblem(log, set)).toBe("");
    expect(recorded(s)).toBe(1);
    expect(set).toMatchObject({ weight: null, rir: null });
  });

  it("retains side-specific reserve for a prescribed timed plank", () => {
    const program = createSeedProgram(1);
    const plank = program.library.find(item => item.contentKey === "side-plank")!;
    program.workouts[0].slots.push(libraryToSlot(plank, "plank", "5"));
    const s = createSession(program, "w1", "test", 2);
    const { log, set } = atStep(s, s.queue.length - 1)!;
    expect(prescription(log)).toBe("30–45 с");
    set.left = { reps: 35, rir: 2 };
    set.right.reps = 30;
    expect(setProblem(log, set)).toMatch(/запас.*справа/);
    set.right.rir = 1;
    expect(setProblem(log, set)).toBe("");
  });

  it("keeps assistance, bodyweight and the coach's original target distinct", () => {
    const s = fresh("w4");
    const { log, set } = atStep(s, 2)!;
    set.weight = null;
    expect(setProblem(log, set)).toContain("противовеса");
    expect(prescription(log)).toBe("Помощь 49,5 кг · 8–12 повт.");
    expect(briefName(log.name)).toBe("Подтягивания в гравитроне");
    const body = atStep(s, 3)!;
    expect(prescription(body.log)).toBe("Свой вес · до максимума");
    body.set.reps = 14;
    body.set.rir = 1;
    expect(setProblem(body.log, body.set)).toBe("");
  });
});

describe("workout labels", () => {
  it("rounds remaining time up until the final millisecond and clamps expired timers", () => {
    expect([-12, 0, 1, 1000, 1001, 59999, 60000, 60001, 90000, 3600000].map(timerText))
      .toEqual(["0:00", "0:00", "0:01", "0:01", "0:02", "1:00", "1:00", "1:01", "1:30", "60:00"]);
  });

  it("uses Russian singular, paucal and plural labels including the teens", () => {
    expect([0, 1, 2, 5, 11, 14, 21, 23, 112].map(sets)).toEqual([
      "0 подходов", "1 подход", "2 подхода", "5 подходов", "11 подходов",
      "14 подходов", "21 подход", "23 подхода", "112 подходов",
    ]);
    expect([1, 4, 12].map(exercises)).toEqual(["1 упражнение", "4 упражнения", "12 упражнений"]);
  });
});

it("names the side according to the movement and handles custom exercises", () => {
  expect(sideName("ext-rot","left")).toBe("Левая рука");
  expect(sideName("neutral-row","right")).toBe("Правая рука");
  expect(sideName("reverse-lunge","left")).toBe("Левая нога");
  expect(sideName("pallof","left")).toBe("Левая сторона");
  expect(sideName(null,"right")).toBe("Правая сторона");
});
