import type {ExerciseLog, LoggedSet, Session} from "./types";
import {formatNum, formatRepRange, manualEntry} from "./logic";

export function noun(n:number, forms:[string,string,string]) {
  const t = n % 10;
  return n + " " + forms[n%100 >= 11 && n%100 <= 14 ? 2 : t === 1 ? 0 : t >= 2 && t <= 4 ? 1 : 2];
}
export const exercises = (n:number) => noun(n, ["упражнение","упражнения","упражнений"]);
export const sets = (n:number) => noun(n, ["подход","подхода","подходов"]);
export const kg = (v:number) => formatNum(v).replace(".",",") + " кг";
export const briefName = (name:string) => name.replace(/\s+\([^()]*\)\s*$/, "") || name;
export const prescription = (log:ExerciseLog) => {
  const reps = formatRepRange(log);
  const value = log.plannedWeight;
  if (log.loadMode === "time") return reps;
  const load = value == null ? (log.loadMode === "bodyweight" ? "Свой вес" : "") :
    (log.loadMode === "assisted" ? "Помощь " : "") + kg(value);
  return [load, log.repsAreMax ? "до максимума" : reps + " повт."].filter(Boolean).join(" · ");
};

export function atStep(s:Session, cursor = s.cursor) {
  const step = s.queue[cursor];
  if (!step) return;
  const i = s.exercises.findIndex(e => e.slotId === step.slotId);
  const log = s.exercises[i];
  const set = log?.sets[step.setIndex];
  if (log && set) return {log,set,step,index:i};
}

export function setProblem(log:ExerciseLog, set:LoggedSet):string {
  const valid = (value:number|null) => value != null && Number.isFinite(value) && value >= 0;
  if ((log.loadMode === "weight" || log.loadMode === "assisted") && !valid(set.weight))
    return log.loadMode === "assisted" ? "Укажите вес противовеса." : "Укажите вес в килограммах.";
  const sides = log.unilateral ? [set.left, set.right] : [set];
  for (const [index,side] of sides.entries()) {
    const which = log.unilateral ? (index === 0 ? " слева" : " справа") : "";
    if (!valid(side.reps)) return "Укажите " + (log.loadMode === "time" ? "секунды" : "повторы") + which + ".";
    if (!Number.isInteger(side.reps)) return "Укажите " + (log.loadMode === "time" ? "секунды" : "повторы") + which + " целым числом.";
    if (!manualEntry(log.contentKey) && !valid(side.rir)) return "Выберите запас" + which + ".";
  }
  return "";
}
export function recorded(s: Session) {
  return s.queue.filter((_,i) => {
    const item = atStep(s,i);
    return item && !setProblem(item.log,item.set);
  }).length;
}
export const timerText = (ms:number) => {
  const sec = Math.max(0, Math.ceil(ms/1000));
  return Math.floor(sec/60) + ":" + String(sec%60).padStart(2, "0");
};

const armExercises = new Set(["ext-rot", "row-upper", "neutral-row", "lever-row", "y-raise",
  "cable-row-knee", "cable-fly-upper", "pullover"]);
const legExercises = new Set(["reverse-lunge", "bulgarian"]);

export function sideName(key: string | null, side: "left" | "right") {
  const noun = key && armExercises.has(key) ? "рука" : key && legExercises.has(key) ? "нога" : "сторона";
  return (side === "left" ? "Левая " : "Правая ") + noun;
}
