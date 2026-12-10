import type { ExerciseLog, ExerciseSlot, LoggedSet, Program, Session } from "./types";
import { emptySet } from "./logic";

function fill(slot: ExerciseSlot, make: (set: LoggedSet, index: number) => LoggedSet): ExerciseLog {
  return {
    slotId: slot.id,
    contentKey: slot.contentKey,
    name: slot.name,
    group: slot.group,
    letter: slot.letter,
    note: "",
    sets: Array.from({ length: slot.sets }, (_, i) => make(emptySet(slot.weight), i)),
    videoDone: false,
    repMin: slot.repMin,
    repMax: slot.repMax,
    repsAreMax: slot.repsAreMax,
    loadMode: slot.loadMode,
    unilateral: slot.unilateral,
    increment: slot.increment,
    plannedWeight: slot.weight,
    tagAfter: "keep",
    suggestReduce: false,
    suggestAddWeight: false,
    addWeightTo: null,
    reason: "",
    appliedWeight: slot.weight,
    appliedRepMin: slot.repMin,
    appliedRepMax: slot.repMax,
    minReps: null,
    missedBottom: false,
    usedWeight: slot.weight,
    deloadSkipped: false,
  };
}

function straight(weight: number, reps: number, rir = 2): (set: LoggedSet) => LoggedSet {
  return () => ({ weight, reps, rir, left: { reps: null, rir: null }, right: { reps: null, rir: null } });
}

function sides(weight: number, left: number, right: number): (set: LoggedSet) => LoggedSet {
  return () => ({
    weight,
    reps: null,
    rir: null,
    left: { reps: left, rir: 2 },
    right: { reps: right, rir: 2 },
  });
}

export function buildDemoSessions(program: Program, now = Date.now()): Session[] {
  const w1 = program.workouts[0];
  const byId = new Map(w1.slots.map((s) => [s.id, s]));
  const hammerW = [20, 20, 22.5, 22.5, 22.5, 25, 25, 25];
  const hammerR = [12, 14, 12, 13, 15, 12, 14, 15];
  const rowW = [10, 10, 12, 12, 12, 12, 12, 12];
  const rowL = [8, 8, 8, 9, 9, 10, 10, 11];
  const rowR = [10, 10, 10, 11, 11, 12, 12, 12];

  return hammerW.map((weight, i) => {
    const started = now - (hammerW.length - i) * 4 * 24 * 60 * 60 * 1000;
    const hammer = byId.get("t1-2a")!;
    const row = byId.get("t1-4a")!;
    const rot = byId.get("t1-1a")!;
    const exercises: ExerciseLog[] = [
      fill(rot, sides(2.5, 12, 13)),
      fill(hammer, straight(weight, hammerR[i], 2)),
      fill(row, sides(rowW[i], rowL[i], rowR[i])),
    ];
    const session: Session = {
      id: `demo-${i}`,
      workoutId: w1.id,
      workoutName: w1.name,
      status: "done",
      startedAt: started,
      finishedAt: started + 42 * 60 * 1000,
      note: i === hammerW.length - 1 ? "Левая на тяге ещё догоняет." : "",
      cursor: 0,
      reviewing: false,
      restUntil: null,
      deloadApplied: false,
      queue: [],
      exercises,
    };
    return session;
  });
}
