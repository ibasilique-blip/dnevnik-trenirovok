import { addStep, findSlot, manualEntry, plannedSetCount, priorFromLog } from "./logic";
import { loadRows, localDay, shiftDay } from "./load-week";
import { atStep, kg, setProblem } from "./orientation";
import type { ExerciseLog, LoadEntry, LoggedSet, Program, Session } from "./types";

export interface LiveAdvice {
  kind: "rest" | "weight" | "target" | "stop" | "keep";
  /** Extra seconds for rest, otherwise an absolute target in kg, repetitions or seconds. */
  value?: number;
  title: string;
  reason: string;
  action: string;
  context?: string;
}

/** Future adapter may supply one short, user-approved observation for the session day. */
export interface WellnessContext { day: string; summary: string }

function recentContext(session: Session, history: Session[], entries: LoadEntry[], wellness?: WellnessContext) {
  const today = localDay(session.startedAt);
  const earliest = shiftDay(today, -2);
  const prior = history.filter(s => s.id !== session.id && s.finishedAt != null && s.finishedAt <= session.startedAt);
  // Sport records only have a civil date. Do not infer which activity came first.
  const row = loadRows(prior, entries).find(r => r.date >= earliest && r.date <= today);
  if (!row) return wellness?.day === today ? wellness.summary.trim() || undefined : undefined;
  const sport = row.event?.format === "tournament" ? "турнир по сквошу"
    : row.event?.format === "club" ? "клубный день по сквошу"
    : ({ squash: "сквош", step: "степ-аэробика", flexibility: "гибкость", gym: "силовая" })[row.kind];
  const date = row.date.split("-").reverse().slice(0, 2).join(".");
  return date + " · " + sport + (row.rpe == null ? "" : " · RPE " + row.rpe + "/10");
}

function point(log: ExerciseLog, set?: LoggedSet) {
  if (!set || (log.unilateral && (!set.left || !set.right)) || setProblem(log, set)) return;
  const sides = log.unilateral ? [set.left, set.right] : [set];
  if (!sides.every(s => Number.isInteger(s.rir) && s.rir! <= 4)) return;
  const weight = log.loadMode === "bodyweight" ? set.weight ?? 0 : set.weight;
  // Keep reps and reserve from the same side. A difficult right side must not
  // turn a voluntarily shortened left side into a low-reserve miss.
  const reps = Math.min(...sides.map(s => s.reps!));
  return { weight, reps, rir: Math.min(...sides.filter(s => s.reps === reps).map(s => s.rir!)) };
}

function pastResult(session: Session, log: ExerciseLog, index: number, history: Session[], since: number | null) {
  const candidates = history.filter(s => s.status === "done" && s.id !== session.id && !s.deloadApplied &&
    s.workoutId === session.workoutId && s.finishedAt != null && s.finishedAt <= session.startedAt &&
    (since == null || s.startedAt >= since)).sort((a, b) => b.finishedAt! - a.finishedAt!);
  for (const s of candidates) {
    const old = s.exercises.find(e => e.slotId === log.slotId);
    if (!old || old.liveAdjusted || old.liveTarget || old.deloadSkipped ||
        old.contentKey !== log.contentKey || (!log.contentKey && old.name !== log.name) ||
        old.loadMode !== log.loadMode || old.unilateral !== log.unilateral ||
        old.repMin !== log.repMin || old.repMax !== log.repMax || old.repsAreMax !== log.repsAreMax ||
        old.sets.length !== log.sets.length || old.plannedWeight !== log.plannedWeight ||
        !priorFromLog(old, plannedSetCount(s, log.slotId)).signature) continue;
    const result = point(old, old.sets[index]);
    if (result) return result;
  }
}

const reserve = (n: number) => n === 4 ? "4+" : String(n);
const rest = (reason: string): LiveAdvice => ({
  kind: "rest", value: 30, title: "Чуть больше отдыха", reason, action: "Добавить 30 с",
});
const keep = (reason: string): LiveAdvice => ({
  kind: "keep", title: "Сохраните нагрузку", reason, action: "По плану",
});

// Interaction heuristics, not physiological limits. No rule can raise the workload.
// Compare repeats of this slot only, never the adjacent member of a superset.
function recommendation(session: Session, log: ExerciseLog, index: number, history: Session[], since: number | null): LiveAdvice | null {
  const set = log.sets[index];
  const current = point(log, set);
  if (!current) return null;
  const { reps, rir, weight } = current;
  const time = log.loadMode === "time";
  const assisted = log.loadMode === "assisted";
  const unit = time ? "с" : "повт.";
  const gap = time ? 5 : 2;
  const targetAt = (i: number) => log.liveTarget && i >= log.liveTarget.from ? log.liveTarget : undefined;
  const floorAt = (i: number) => targetAt(i)?.reps ?? (log.repsAreMax ? 0 : log.repMin);
  const floor = floorAt(index);
  const planned = targetAt(index)?.weight ?? log.plannedWeight;
  const expected = log.loadMode === "bodyweight" ? planned ?? 0 : planned;
  const prior = point(log, log.sets[index - 1]);
  const previous = prior?.weight === weight ? prior : undefined;
  const past = session.deloadApplied || targetAt(index) || weight !== expected ? undefined
    : pastResult(session, log, index, history, since);
  const missed = reps < floor;
  const low = rir <= 1;
  const shortfall = `${reps} ${unit} при минимуме ${floor}. Запас — ${reserve(rir)}.`;
  const target = (reason: string, value: number): LiveAdvice =>
    ({ kind: "target", value, reason, title: log.unilateral ? "Одна цель для обеих сторон" : "Сократите объём",
      action: `Цель · ${value} ${unit}` });

  if (missed && low && prior && prior.reps < floorAt(index - 1) && prior.rir <= 1) {
    return { kind: "stop", title: "Можно закончить упражнение",
      reason: "Два подхода ниже минимума, оба почти без запаса.", action: "Завершить упражнение" };
  }

  if (log.unilateral) {
    const { left, right } = set;
    const differentReps = Math.abs(left.reps! - right.reps!) >= gap;
    const differentReserve = Math.min(left.rir!, right.rir!) <= 1 && Math.abs(left.rir! - right.rir!) >= 2;
    if (differentReps || differentReserve) {
      const reason = differentReps ? `Слева ${left.reps} ${unit}, справа ${right.reps} ${time ? "с." : "повт."}`
        : `Запас слева — ${reserve(left.rir!)}, справа — ${reserve(right.rir!)}.`;
      if (session.deloadApplied || !reps || !differentReps || log.repsAreMax || weight !== expected) return rest(reason);
      if (log.repMin === log.repMax && reps >= log.repMax) return keep(reason);
      return target(reason, Math.min(reps, targetAt(index)?.reps ?? log.repMax));
    }
  }

  if (missed) {
    const repeat = past && past.reps < floor && past.rir <= 1;
    const reason = repeat ? `Снова ниже минимума. Сейчас ${reps} ${unit}, в прошлый раз — ${past.reps}.` : shortfall;
    if (!low || session.deloadApplied) return rest(reason);
    if (time || (log.loadMode === "bodyweight" && weight === 0 && !expected)) {
      return reps > 0 ? target(reason, reps) : rest(reason);
    }
    if (weight == null || expected == null) return rest(reason);
    if (assisted ? weight < expected : weight > expected) {
      return { ...keep(`В плане ${assisted ? "помощь " : ""}${kg(expected)}, по факту ${kg(weight)}. Получилось ${reps} из ${floor}.`),
        title: "Вернитесь к плану" };
    }
    if (Number.isFinite(log.increment) && log.increment > 0) {
      const value = addStep(weight, assisted ? log.increment : -log.increment);
      if (Number.isFinite(value) && value > 0 && (assisted ? value > weight : value < weight)) {
        return { kind: "weight", value, reason, title: assisted ? "Увеличьте противовес" : "Снизьте вес на один шаг",
          action: (assisted ? "Помощь " : "Взять ") + kg(value) };
      }
    }
    return rest(reason);
  }

  for (const reference of [previous, past]) {
    if (!reference) continue;
    const when = reference === previous ? "В прошлом подходе" : "В прошлый раз";
    if (reference.reps - reps >= Math.max(gap, reference.reps * 0.25) && rir <= 2 && rir <= reference.rir) {
      return rest(`${when} было ${reference.reps} ${unit}, сейчас ${reps} ${unit} с той же нагрузкой.`);
    }
    if (!time && low && reference.rir - rir >= 2 && reps <= reference.reps) {
      return rest(`${when} запас был ${reserve(reference.rir)}, сейчас — ${reserve(rir)}.`);
    }
  }
  if (index === 0 && floor > 0 && reps === floor && rir === 0) {
    return rest(`Уже в первом подходе ${reps} ${unit} без запаса.`);
  }
  if (!session.deloadApplied && !log.repsAreMax && !time && rir === 4 && reps >= log.repMax &&
      weight === expected && (reps >= log.repMax + gap || (past && past.rir <= 2 && reps >= past.reps))) {
    return keep("Верхняя граница достигнута с запасом 4+. Одного подхода мало для прибавки.");
  }
  return null;
}

/** cursor is the completed queue step. Calculation does not apply or persist any changes. */
export function analyseSet(session: Session, cursor: number, history: Session[], entries: LoadEntry[],
  program: Program, wellness?: WellnessContext): LiveAdvice | null {
  const item = atStep(session, cursor);
  if (!item || session.status !== "active" || session.reviewing) return null;
  const { log, step } = item;
  const slot = findSlot(program, log.slotId)?.slot;
  if (!slot || manualEntry(log.contentKey) || slot.contentKey !== log.contentKey || slot.loadMode !== log.loadMode ||
      slot.unilateral !== log.unilateral ||
      (slot.planEditedAt != null && slot.planEditedAt > session.startedAt)) return null;
  const advice = recommendation(session, log, step.setIndex, history, slot.planEditedAt);
  // Analyse the last set too, but do not interrupt a different exercise or the review.
  if (!session.queue.slice(cursor + 1).some(q => q.slotId === log.slotId && q.setIndex > step.setIndex)) return null;
  if (!advice || advice.kind === "keep") return advice;
  // Context may explain what was logged. It never participates in action selection.
  const context = recentContext(session, history, entries, wellness);
  return context ? { ...advice, context } : advice;
}
