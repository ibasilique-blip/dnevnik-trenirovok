import { createSession, formatRepRange } from "../logic";
import { kg, noun, sets } from "../orientation";
import type { ExerciseSlot, Program, Session, Workout } from "../types";

export interface Placement { workout: Workout; slot: ExerciseSlot }

export function placements(program: Program, key: string | null): Placement[] {
  return key ? program.workouts.flatMap(workout => workout.slots
    .filter(slot => slot.contentKey === key).map(slot => ({ workout, slot }))) : [];
}

type Target = Pick<ExerciseSlot, "sets" | "weight" | "repMin" | "repMax" | "repsAreMax" | "loadMode" | "unilateral">;

// Match the plan screen, including its current session snapshot and deload calculation.
export function targetFor(program: Program, active: Session | null, { workout, slot }: Placement): Target {
  const session = active?.workoutId === workout.id ? active
    : program.deload ? createSession(program, workout.id, "preview") : null;
  const log = session?.exercises.find(x => x.slotId === slot.id && x.contentKey === slot.contentKey);
  return log ? { ...log, sets: log.sets.length, weight: log.plannedWeight } : slot;
}

export function dose(target: Target) {
  const { repMin, repMax, repsAreMax, loadMode, unilateral, weight } = target;
  const unit = noun(repMax, ["повтору", "повтора", "повторов"]).split(" ")[1];
  const reps = repMin === 1 && repMax === 1 ? "одному повтору" : formatRepRange(target) + " " + unit;
  const amount = repsAreMax ? "до максимума"
    : "по " + (loadMode === "time" ? formatRepRange(target).replace(" ", " ") : reps);
  const load = weight == null || loadMode === "time" ? ""
    : (loadMode === "assisted" ? "помощь " : loadMode === "bodyweight" ? "+" : "") + kg(weight).replace(" ", " ");
  return { label: sets(target.sets) + " " + amount + (unilateral ? " на сторону" : ""), load };
}

const favoritesKey = "dnevnik:cards:favorites-v1";
export function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(favoritesKey) || "[]");
    return Array.isArray(value) ? value.filter(x => typeof x === "string") : [];
  } catch { return []; }
}

export function toggleFavorite(key: string) {
  const items = new Set(readFavorites());
  if (items.has(key)) items.delete(key);
  else items.add(key);
  const keys = [...items];
  localStorage.setItem(favoritesKey, JSON.stringify(keys));
  return keys;
}
