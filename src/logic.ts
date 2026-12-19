import type {
  BackupFile,
  CoachTag,
  ExerciseLog,
  ExerciseSlot,
  LibraryExercise,
  LoadEntry,
  LoadMode,
  LoggedSet,
  Program,
  QueueStep,
  Session,
  Workout,
} from "./types";
import { validLoadEntries } from "./load-data";

export interface PerfSet {
  reps: number;
  rir: number;
  weight: number | null;
}

export interface PriorPoint {
  weight: number | null;
  minReps: number;
  missedBottom: boolean;
  signature?: string;
  qualified?: boolean;
}

export interface DecisionInput {
  mode: LoadMode;
  repMin: number;
  repMax: number;
  repsAreMax: boolean;
  weight: number | null;
  increment: number;
  sets: PerfSet[];
  prior: PriorPoint[];
  addWeightAt?: number;
  expectedSets?: number;
  techniqueStable?: boolean;
  unilateral?: boolean;
  contentKey?: string | null;
  deload?: boolean;
}

export interface Decision {
  tag: CoachTag;
  nextWeight: number | null;
  nextRepMin: number;
  nextRepMax: number;
  suggestReduce: boolean;
  suggestAddWeight: boolean;
  addWeightTo: number | null;
  reason: string;
  minReps: number | null;
  missedBottom: boolean;
  usedWeight: number | null;
}

export function addStep(weight: number, delta: number): number {
  return Math.round((weight + delta) * 1000) / 1000;
}

/** Move weight by about 10% in the given direction, snapped to the exercise increment. */
export function nudge(weight: number, direction: 1 | -1, step: number): number {
  const safeStep = step > 0 ? step : 0.5;
  const target = weight * (direction === -1 ? 0.9 : 1.1);
  let steps = Math.round((target - weight) / safeStep);
  if (direction === -1 && steps >= 0) steps = -1;
  if (direction === 1 && steps <= 0) steps = 1;
  return Math.max(0, addStep(weight, steps * safeStep));
}

export function roundToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return value;
  if (!step || step <= 0) return Math.round(value * 100) / 100;
  return Math.round((Math.round(value / step) * step) * 1000) / 1000;
}

export function parseDecimal(raw: string): number | null {
  const t = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!t || t === "." || t === "-") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 1000) / 1000;
}

export function formatNum(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  const r = Math.round(n * 1000) / 1000;
  if (Number.isInteger(r)) return String(r);
  return String(r);
}

export function formatRepRange(slot: {
  repMin: number;
  repMax: number;
  repsAreMax: boolean;
  loadMode?: LoadMode;
}): string {
  if (slot.repsAreMax) return "max";
  const unit = slot.loadMode === "time" ? " с" : "";
  if (slot.repMin === slot.repMax) return `${slot.repMin}${unit}`;
  return `${slot.repMin}–${slot.repMax}${unit}`;
}

export function slotLabel(slot: { group: string; letter: string }): string {
  if (slot.group && slot.letter) return `${slot.group}${slot.letter}`;
  if (slot.group) return slot.group;
  return "•";
}

export function tagLabel(tag: CoachTag | null): string {
  if (tag === "increase") return "Увеличиваем вес";
  if (tag === "keep") return "Оставляем вес";
  if (tag === "consolidate") return "Закрепляем вес";
  return "";
}

export function groupSlots<T extends { id: string; group: string }>(slots: T[]): T[][] {
  const groups: T[][] = [];
  for (const slot of slots) {
    const prev = groups[groups.length - 1];
    if (prev && slot.group && prev[0].group === slot.group) prev.push(slot);
    else groups.push([slot]);
  }
  return groups;
}

export function buildQueue(slots: { id: string; group: string; sets: number }[]): QueueStep[] {
  const steps: QueueStep[] = [];
  for (const group of groupSlots(slots)) {
    const max = Math.max(0, ...group.map((s) => s.sets));
    for (let i = 0; i < max; i++) {
      for (const slot of group) {
        if (i < slot.sets) steps.push({ slotId: slot.id, setIndex: i });
      }
    }
  }
  return steps;
}

export function deloadSets(sets: number, factor = 0.6): number {
  return Math.max(1, Math.round(sets * factor));
}

export function deloadWeight(weight: number | null, factor: number, step: number, mode: LoadMode = "weight"): number | null {
  if (weight == null || !Number.isFinite(factor) || factor >= 0.999 || factor <= 0 || !Number.isFinite(step) || step <= 0 || mode === "time") return weight;
  if (weight === 0 && mode !== "assisted") return weight;
  const delta = Math.max(1, Math.round(weight * (1 - factor) / step)) * step;
  return Math.max(0, addStep(weight, mode === "assisted" ? delta : -delta));
}

export function epley(weight: number, reps: number): number | null {
  if (!(weight > 0) || !(reps > 0)) return null;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function emptySide(): { reps: number | null; rir: number | null } {
  return { reps: null, rir: null };
}

export function emptySet(weight: number | null): LoggedSet {
  return { weight, reps: null, rir: null, left: emptySide(), right: emptySide() };
}

function validValue(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

// A unilateral set counts only if both sides have reps AND RIR.
export function performanceSets(log: { unilateral: boolean; sets: LoggedSet[] }): PerfSet[] {
  return log.sets.flatMap((set) => {
    if (log.unilateral) {
      const l = set.left, r = set.right;
      if (!validValue(l?.reps) || !validValue(r?.reps) || !validValue(l?.rir) || !validValue(r?.rir)) return [];
      return [{ reps: Math.min(l.reps, r.reps), rir: Math.min(l.rir, r.rir), weight: set.weight }];
    }
    if (!validValue(set.reps) || !validValue(set.rir)) return [];
    return [{ reps: set.reps, rir: set.rir, weight: set.weight }];
  });
}

// The signature describes a comparable, fully recorded prescription, not an outcome.
function evidence(input: DecisionInput): { signature?: string; weight: number | null; minReps: number | null; missedBottom: boolean; qualified: boolean } {
  const invalid = { weight: input.weight, minReps: null, missedBottom: false, qualified: false };
  const count = input.expectedSets ?? input.sets.length;
  if (input.deload || !Number.isInteger(count) || count < 1 || input.sets.length !== count ||
      !input.sets.every((s) => validValue(s.reps) && validValue(s.rir))) return invalid;
  const weights = input.sets.map((s) => input.mode === "bodyweight" && s.weight === null ? 0 : s.weight);
  const weight = weights[0];
  if (!weights.every((w) => w === weight)) return invalid;
  if (input.mode === "time" ? weight !== null : !validValue(weight)) return invalid;
  const planned = input.mode === "bodyweight" && input.weight === null ? 0 : input.weight;
  if (planned !== weight) return invalid;
  if (!input.repsAreMax && (!validValue(input.repMin) || !validValue(input.repMax) || input.repMax < input.repMin || input.repMax === 0)) return invalid;
  const minReps = Math.min(...input.sets.map((s) => s.reps));
  const threshold = input.repsAreMax ? (input.addWeightAt ?? 15) : input.repMax;
  return {
    signature: JSON.stringify([input.mode, input.repMin, input.repMax, input.repsAreMax, threshold, weight, count, input.unilateral ?? false, input.contentKey ?? null]),
    weight, minReps, missedBottom: !input.repsAreMax && minReps < input.repMin,
    qualified: input.techniqueStable === true && minReps >= threshold && input.sets.every((s) => s.rir >= 2),
  };
}

export function decide(input: DecisionInput): Decision {
  const e = evidence(input);
  const result: Decision = {
    tag: "keep", nextWeight: input.weight, nextRepMin: input.repMin, nextRepMax: input.repMax,
    suggestReduce: false, suggestAddWeight: false, addWeightTo: null,
    minReps: e.minReps, missedBottom: e.missedBottom,
    usedWeight: e.signature ? e.weight : null,
    reason: "План без изменений: недостаточно сопоставимых данных.",
  };
  if (manualEntry(input.contentKey)) return { ...result, reason: "Объём задаётся вручную. План без изменений." };
  if (input.deload) return { ...result, reason: "Разгрузка. План без изменений." };
  if (!e.signature || e.minReps === null) return result;
  const prev = input.prior.at(-1);
  const before = input.prior.at(-2);
  const comparable = (p: PriorPoint | undefined): p is PriorPoint => p?.signature === e.signature;
  const inc = validValue(input.increment) && input.increment > 0 ? input.increment : 0;
  const threshold = input.repsAreMax ? (input.addWeightAt ?? 15) : input.repMax;
  const atTop = e.minReps >= threshold;
  const twoMiss = e.missedBottom && comparable(prev) && prev.missedBottom;
  const flat = comparable(prev) && comparable(before) && before.minReps >= prev.minReps && prev.minReps >= e.minReps;
  const assisted = input.mode === "assisted", body = input.mode === "bodyweight";
  const weight = e.weight;

  if (e.qualified && comparable(prev) && prev.qualified === true) {
    if (input.mode === "time") return { ...result, tag: "increase", nextRepMin: input.repMin + 5, nextRepMax: input.repMax + 5, reason: "Два успешных занятия. Увеличиваем время на 5 секунд." };
    if (!inc || weight === null) return { ...result, reason: "Два успешных занятия. Укажите допустимый шаг нагрузки." };
    if (assisted && weight === 0) return { ...result, reason: "Помощь уже 0. Не уменьшаем противовес." };
    if (body && (weight === 0 || input.repsAreMax)) return { ...result, tag: "increase", suggestAddWeight: true, addWeightTo: addStep(weight, inc), reason: "Два успешных занятия. Можно вручную подтвердить дополнительный вес." };
    const nextWeight = assisted ? Math.max(0, addStep(weight, -inc)) : addStep(weight, inc);
    if (nextWeight === weight) return result;
    return { ...result, tag: "increase", nextWeight, reason: "Два успешных занятия, RIR ≥ 2, стабильная техника. Один шаг нагрузки; начните с нижней границы." };
  }
  // Reaching the target without reserve/confirmation is not a plateau requiring a cut.
  if (atTop) return { ...result, tag: e.qualified ? "keep" : "consolidate", reason: e.qualified ? "Первое успешное занятие. Повторите результат на той же нагрузке." : "Верх достигнут. Нужен RIR ≥ 2 и подтверждение стабильной техники." };
  if (twoMiss || flat) {
    const reduced = { ...result, tag: "consolidate" as const, suggestReduce: true, reason: twoMiss ? "Два сопоставимых занятия ниже диапазона." : "Три сопоставимых занятия без роста." };
    if (input.mode === "time") {
      const nextRepMin = Math.max(1, input.repMin - 5);
      return { ...reduced, nextRepMin, nextRepMax: Math.max(nextRepMin, input.repMax - 5) };
    }
    if (body && weight === 0) return { ...reduced, reason: `${reduced.reason} Упростите вариант упражнения вручную.` };
    if (!inc || weight === null) return { ...reduced, reason: `${reduced.reason} Уточните шаг нагрузки вручную.` };
    return { ...reduced, nextWeight: nudge(weight, assisted ? 1 : -1, inc) };
  }
  if (e.missedBottom || input.sets.some((s) => s.rir === 0) || (!input.repsAreMax && e.minReps <= input.repMin)) return { ...result, tag: "consolidate", reason: "Закрепляем нагрузку, добираем повторы и технику." };
  return { ...result, reason: "В диапазоне. Сначала прибавляем повторы." };
}

function inputForLog(log: ExerciseLog, prior: PriorPoint[], expectedSets = log.sets.length, deload = false): DecisionInput {
  return { mode: log.loadMode, repMin: log.repMin, repMax: log.repMax, repsAreMax: log.repsAreMax,
    weight: log.plannedWeight, increment: log.increment, sets: performanceSets(log), prior,
    expectedSets: !log.liveAdjusted && log.sets.length === expectedSets ? expectedSets : 0, techniqueStable: log.techniqueStable === true, unilateral: log.unilateral, contentKey: log.contentKey, deload };
}

export function priorFromLog(log: ExerciseLog, expectedSets = log.sets.length, deload = false): PriorPoint {
  const e = evidence(inputForLog(log, [], expectedSets, deload || log.deloadSkipped));
  return { weight: e.weight, minReps: e.minReps ?? 0, missedBottom: e.missedBottom, signature: e.signature, qualified: e.qualified };
}

export function decideForLog(log: ExerciseLog, prior: PriorPoint[], expectedSets = log.sets.length, deload = false): Decision {
  const result = decide(inputForLog(log, prior, expectedSets, deload));
  if (!log.liveAdjusted) return result;
  const reason = log.liveStopped != null ? "Упражнение завершено досрочно." : "Нагрузка или отдых изменены только на сегодня.";
  return { ...result, reason: reason + " План сохранён. Этот результат не идёт в зачёт повышения." };
}

export function plannedSetCount(session: Session, slotId: string): number {
  const indexes = session.queue.filter((step) => step.slotId === slotId).map((step) => step.setIndex).sort((a, b) => a - b);
  return indexes.every((index, i) => index === i) ? indexes.length : 0;
}

// Same entry point for review and save; plan edits during an active session lock it.
export function decisionForSessionLog(session: Session, log: ExerciseLog, history: Session[], program: Program): Decision {
  const slot = findSlot(program, log.slotId)?.slot;
  const edited = slot?.planEditedAt ?? null;
  const locked = !slot || (edited !== null && edited > session.startedAt);
  const prior = priorsForSlot(history, log.slotId, session.startedAt, edited);
  const d = decideForLog(log, prior, plannedSetCount(session, log.slotId), session.deloadApplied || locked);
  return locked ? { ...d, nextWeight: slot?.weight ?? log.plannedWeight, reason: "Назначение изменено или удалено. Автоматически не меняем план." } : d;
}

// Conditioning, mobility and drills have no strength progression or invented RIR.
export function manualEntry(key: string | null | undefined): boolean {
  return typeof key === "string" && key.startsWith("db:manual:");
}

export function completeLog(session: Session, log: ExerciseLog): boolean {
  const count = plannedSetCount(session, log.slotId);
  if (count < 1 || log.sets.length !== count) return false;
  if (manualEntry(log.contentKey)) return log.sets.every(s =>
    (!(log.loadMode === "weight" || log.loadMode === "assisted") || validValue(s.weight)) &&
    (log.unilateral ? validValue(s.left?.reps) && validValue(s.right?.reps) : validValue(s.reps)));
  return performanceSets(log).length === count;
}

export function applyDecision(log: ExerciseLog, decision: Decision, nextWeight: number | null, deload: boolean): ExerciseLog {
  return {
    ...log,
    tagAfter: decision.tag,
    suggestReduce: decision.suggestReduce,
    suggestAddWeight: decision.suggestAddWeight,
    addWeightTo: decision.addWeightTo,
    reason: decision.reason,
    minReps: decision.minReps,
    missedBottom: decision.missedBottom,
    usedWeight: decision.usedWeight,
    appliedWeight: deload ? log.plannedWeight : nextWeight,
    appliedRepMin: deload ? log.repMin : decision.nextRepMin,
    appliedRepMax: deload ? log.repMax : decision.nextRepMax,
    deloadSkipped: deload,
  };
}

export function slotAfterLog(slot: ExerciseSlot, log: ExerciseLog): ExerciseSlot {
  if (log.deloadSkipped) return slot;
  return {
    ...slot,
    coachTag: log.tagAfter,
    weight: log.appliedWeight,
    repMin: log.appliedRepMin,
    repMax: log.appliedRepMax,
    planEditedAt: slot.planEditedAt,
  };
}

export function latestAppliedLog(sessions: Session[], slotId: string): ExerciseLog | null {
  const done = sessions
    .filter((s) => s.status === "done")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  for (const session of done) {
    const log = session.exercises.find((e) => e.slotId === slotId && !e.deloadSkipped && (e.tagAfter || e.manualWeightOverride));
    if (log) return log;
  }
  return null;
}

export function restoreSlotFromHistory(slot: ExerciseSlot, sessions: Session[]): ExerciseSlot {
  const eligible = slot.planEditedAt == null ? sessions : sessions.filter((s) => s.startedAt >= slot.planEditedAt!);
  const log = latestAppliedLog(eligible, slot.id);
  if (log) return slotAfterLog(slot, log);
  if (slot.planEditedAt != null) return slot;
  return { ...slot, weight: slot.seedWeight, coachTag: slot.seedTag, repMin: slot.seedRepMin, repMax: slot.seedRepMax, planEditedAt: null };
}

export function sideTotals(log: { unilateral: boolean; sets: LoggedSet[] }): { left: number; right: number } | null {
  if (!log.unilateral) return null;
  let left = 0;
  let right = 0;
  let any = false;
  for (const set of log.sets) {
    if (set.left?.reps != null) {
      left += set.left.reps;
      any = true;
    }
    if (set.right?.reps != null) {
      right += set.right.reps;
      any = true;
    }
  }
  return any ? { left, right } : null;
}

export function formatLogSummary(log: ExerciseLog): string {
  const chunks: string[] = [];
  for (const set of log.sets) {
    if (log.unilateral) {
      if (set.left?.reps == null && set.right?.reps == null) continue;
      chunks.push(`${set.left?.reps ?? "–"}/${set.right?.reps ?? "–"}`);
    } else if (set.reps != null) {
      chunks.push(String(set.reps));
    }
  }
  if (!chunks.length) return "";
  const unit = log.loadMode === "time" ? " с" : "";
  const w = log.sets.find((s) => s.weight != null)?.weight ?? null;
  let prefix = "";
  if (log.loadMode === "assisted" && w != null) prefix = `помощь ${formatNum(w)} · `;
  else if (log.loadMode === "bodyweight" && (w == null || w === 0)) prefix = "";
  else if (w != null) prefix = `${formatNum(w)} × `;
  return `${prefix}${chunks.join(", ")}${unit}`;
}

export function topSetWeight(log: ExerciseLog): number | null {
  let best: number | null = null;
  for (const set of log.sets) {
    if (set.weight == null) continue;
    if (best == null || set.weight > best) best = set.weight;
  }
  return best;
}

export function sessionVolume(log: ExerciseLog): number {
  let total = 0;
  for (const set of log.sets) {
    const w = set.weight ?? 0;
    if (log.unilateral) total += w * ((set.left?.reps ?? 0) + (set.right?.reps ?? 0));
    else total += w * (set.reps ?? 0);
  }
  return Math.round(total * 10) / 10;
}

export function bestEpley(log: ExerciseLog, side?: "left" | "right"): number | null {
  if (log.loadMode === "assisted" || log.loadMode === "time") return null;
  let best: number | null = null;
  for (const set of log.sets) {
    const w = set.weight ?? 0;
    if (!(w > 0)) continue;
    const reps = log.unilateral
      ? side === "left"
        ? (set.left?.reps ?? 0)
        : side === "right"
          ? (set.right?.reps ?? 0)
          : Math.max(set.left?.reps ?? 0, set.right?.reps ?? 0)
      : (set.reps ?? 0);
    const est = epley(w, reps);
    if (est != null && (best == null || est > best)) best = est;
  }
  return best;
}

export function estimateMinutes(slots: { sets: number; unilateral: boolean }[], restSeconds: number): number {
  let seconds = 0;
  for (const slot of slots) {
    const work = slot.unilateral ? 50 : 35;
    seconds += slot.sets * (restSeconds + work);
  }
  return Math.max(10, Math.round(seconds / 60));
}

export function safeHttpUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const withProto = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    const url = new URL(withProto);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function youtubeSearchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} техника`)}`;
}

export function weeksSince(from: number, now = Date.now()): number {
  return (now - from) / (7 * 24 * 60 * 60 * 1000);
}

export function deloadDue(program: Program, now = Date.now()): boolean {
  if (program.deload) return false;
  if (program.deloadSnoozeUntil && program.deloadSnoozeUntil > now) return false;
  const anchor = program.lastDeloadAt ?? program.startedAt;
  return weeksSince(anchor, now) >= 6;
}

export function findSlot(program: Program, slotId: string): { workout: Workout; slot: ExerciseSlot } | null {
  for (const workout of program.workouts) {
    const slot = workout.slots.find((s) => s.id === slotId);
    if (slot) return { workout, slot };
  }
  return null;
}

export function activeSessions(sessions: Session[]): Session | null {
  return sessions.find((s) => s.status === "active") ?? null;
}

export interface WeightOverride {
  slotId: string;
  weight: number | null;
}

export function priorsForSlot(sessions: Session[], slotId: string, before: number, since: number | null = null): PriorPoint[] {
  const seen = new Set<string>();
  return sessions
    .filter((s) => s.status === "done" && s.finishedAt != null && s.finishedAt <= before && (since == null || s.startedAt >= since))
    .sort((a, b) => a.finishedAt! - b.finishedAt! || a.startedAt - b.startedAt || a.id.localeCompare(b.id))
    .flatMap((s) => {
      if (seen.has(s.id)) return [];
      seen.add(s.id);
      const log = s.exercises.find((e) => e.slotId === slotId);
      // An attempted but skipped/incomplete exercise (including deload) breaks the streak.
      return log ? [priorFromLog(log, plannedSetCount(s, slotId), s.deloadApplied)] : [];
    });
}

export function finishSessionWithHistory(
  session: Session,
  program: Program,
  history: Session[],
  overrides: WeightOverride[],
  now = Date.now(),
): { session: Session; program: Program } {
  const overrideMap = new Map(overrides.map((o) => [o.slotId, o.weight]));
  const doneLogs = session.exercises.map((log) => {
    const slot = findSlot(program, log.slotId)?.slot;
    const locked = !slot || (slot.planEditedAt != null && slot.planEditedAt > session.startedAt);
    const decision = decisionForSessionLog(session, log, history.filter((s) => s.id !== session.id), program);
    if (manualEntry(log.contentKey)) {
      return { ...applyDecision(log, decision, log.plannedWeight, true), tagAfter: null };
    }
    if (log.liveAdjusted || session.deloadApplied || locked || !completeLog(session, log)) {
      return { ...applyDecision(log, decision, log.plannedWeight, true), tagAfter: null,
        reason: log.liveAdjusted || session.deloadApplied || locked ? decision.reason : "Неполные подходы или RIR. План без изменений.",
        suggestReduce: false, suggestAddWeight: false, addWeightTo: null };
    }
    const override = overrideMap.get(log.slotId);
    const hasOverride = overrideMap.has(log.slotId) && (override === null || validValue(override)) && log.loadMode !== "time";
    const next = hasOverride ? override! : decision.nextWeight;
    if (decision.minReps === null && !hasOverride) return { ...applyDecision(log, decision, log.plannedWeight, true), tagAfter: null };
    const applied = applyDecision(log, decision, next, false);
    if (hasOverride && next !== decision.nextWeight) return { ...applied, reason: `${decision.reason} Вес выбран вручную.`, tagAfter: slot.coachTag, manualWeightOverride: true };
    return applied;
  });

  const finished: Session = {
    ...session,
    status: "done",
    livePause: undefined,
    reviewing: false,
    restUntil: null,
    finishedAt: now,
    exercises: doneLogs,
  };

  const workouts = program.workouts.map((workout) => ({
    ...workout,
    slots: workout.slots.map((slot) => {
      const log = doneLogs.find((e) => e.slotId === slot.id);
      if (!log || log.deloadSkipped) return slot;
      return slotAfterLog(slot, log);
    }),
  }));

  let nextIndex = program.nextIndex;
  const scheduled = program.workouts[program.nextIndex];
  if (scheduled && scheduled.id === session.workoutId) {
    nextIndex = (program.nextIndex + 1) % program.workouts.length;
  }

  let deload = program.deload;
  let lastDeloadAt = program.lastDeloadAt;
  if (deload && session.deloadApplied) {
    const left = deload.sessionsLeft - 1;
    if (left <= 0) {
      deload = null;
      lastDeloadAt = now;
    } else deload = { ...deload, sessionsLeft: left };
  }

  return {
    session: finished,
    program: { ...program, workouts, nextIndex, deload, lastDeloadAt },
  };
}

export function recomputeEditedSession(session: Session, history: Session[], program: Program): { session: Session; program: Program } {
  const original = history.find((s) => s.id === session.id);
  const exercises = session.exercises.map((log) => {
    const old = original?.exercises.find((e) => e.slotId === log.slotId);
    if (!old) return log;
    const changed = JSON.stringify(old.sets) !== JSON.stringify(log.sets);
    if (!changed) return old;
    const corrected = { ...old, sets: log.sets, techniqueStable: false };
    const e = evidence(inputForLog(corrected, [], plannedSetCount(session, log.slotId), session.deloadApplied));
    // Correct actual results only. Do not replay old prescriptions or erase overrides.
    return { ...corrected, minReps: e.minReps, missedBottom: e.missedBottom, usedWeight: e.signature ? e.weight : null };
  });
  return { session: { ...session, exercises }, program };
}

export function createSession(program: Program, workoutId: string, id: string, now = Date.now()): Session {
  const workout = program.workouts.find((w) => w.id === workoutId);
  if (!workout) throw new Error("Нет такой тренировки");
  const deload = program.deload;
  const slots = workout.slots.map((slot) => {
    const strengthDeload = deload && !manualEntry(slot.contentKey) ? deload : null;
    const sets = strengthDeload ? deloadSets(slot.sets, strengthDeload.setFactor) : slot.sets;
    const weight =
      strengthDeload && strengthDeload.weightFactor < 0.999
        ? deloadWeight(slot.weight, strengthDeload.weightFactor, slot.increment, slot.loadMode)
        : slot.weight;
    return { slot, sets, weight };
  });
  const queue = buildQueue(slots.map((s) => ({ id: s.slot.id, group: s.slot.group, sets: s.sets })));
  return {
    id,
    workoutId,
    workoutName: workout.name,
    status: "active",
    startedAt: now,
    finishedAt: null,
    note: "",
    cursor: 0,
    reviewing: false,
    restUntil: null,
    deloadApplied: !!deload,
    queue,
    exercises: slots.map(({ slot, sets, weight }) => ({
      slotId: slot.id,
      contentKey: slot.contentKey,
      name: slot.name,
      group: slot.group,
      letter: slot.letter,
      note: "",
      sets: Array.from({ length: sets }, () => emptySet(weight)),
      videoDone: slot.videoDone,
      techniqueStable: false,
      repMin: slot.repMin,
      repMax: slot.repMax,
      repsAreMax: slot.repsAreMax,
      loadMode: slot.loadMode,
      unilateral: slot.unilateral,
      increment: slot.increment,
      plannedWeight: weight,
      tagAfter: null,
      suggestReduce: false,
      suggestAddWeight: false,
      addWeightTo: null,
      reason: "",
      appliedWeight: weight,
      appliedRepMin: slot.repMin,
      appliedRepMax: slot.repMax,
      minReps: null,
      missedBottom: false,
      usedWeight: weight,
      deloadSkipped: false,
    })),
  };
}

export function libraryToSlot(item: LibraryExercise, id: string, group: string): ExerciseSlot {
  return {
    id,
    contentKey: item.contentKey,
    name: item.name,
    group,
    letter: "",
    sets: item.sets,
    repMin: item.repMin,
    repMax: item.repMax,
    repsAreMax: item.repsAreMax,
    loadMode: item.loadMode,
    unilateral: item.unilateral,
    weight: item.weight,
    seedWeight: item.weight,
    weightNote: "",
    increment: item.increment,
    coachTag: null,
    seedTag: null,
    needsVideo: false,
    videoDone: false,
    trial: true,
    note: "",
    userNote: "",
    videoUrl: "",
    muscleOverride: null,
    seedRepMin: item.repMin,
    seedRepMax: item.repMax,
    planEditedAt: null,
  };
}

export function nextGroupNumber(slots: ExerciseSlot[]): string {
  let max = 0;
  for (const slot of slots) {
    const n = Number.parseInt(slot.group, 10);
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  return String(max + 1);
}

export function blankSlot(id: string, group: string): ExerciseSlot {
  return {
    id,
    contentKey: null,
    name: "Новое упражнение",
    group,
    letter: "",
    sets: 3,
    repMin: 8,
    repMax: 12,
    repsAreMax: false,
    loadMode: "weight",
    unilateral: false,
    weight: null,
    seedWeight: null,
    weightNote: "",
    increment: 2.5,
    coachTag: null,
    seedTag: null,
    needsVideo: false,
    videoDone: false,
    trial: false,
    note: "",
    userNote: "",
    videoUrl: "",
    muscleOverride: { primary: [], secondary: [] },
    seedRepMin: 8,
    seedRepMax: 12,
    planEditedAt: Date.now(),
  };
}

export function moveSlot(slots: ExerciseSlot[], index: number, dir: -1 | 1): ExerciseSlot[] {
  const next = index + dir;
  if (next < 0 || next >= slots.length) return slots;
  const copy = slots.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

// Version 1 remains readable. Validate optional in-session fields before they
// can hide a queued set, restore an undo action or affect eligibility.
function validLiveFields(session: Session) {
  const p = session.livePause;
  if (p !== undefined) {
    if (!p || session.status !== "active" || !Number.isInteger(p.source) || p.source < 0 ||
        !session.queue?.[p.source] || !["rest", "target", "weight", "keep", "stop"].includes(p.kind) ||
        (p.applied !== undefined && typeof p.applied !== "boolean") ||
        (p.wasAdjusted !== undefined && typeof p.wasAdjusted !== "boolean") ||
        (p.applied && !validValue(p.deadline)) || (p.added !== undefined && !validValue(p.added))) return false;
  }
  return !Array.isArray(session.exercises) || session.exercises.every(log => {
    if (!log) return false;
    const index = (n: number) => Number.isInteger(n) && n >= 0 && n < log.sets?.length;
    if ([log.liveAdjusted, log.liveBeforeStop].some(v => v !== undefined && typeof v !== "boolean") ||
        [log.livePrompt, log.liveStopPrompt].some(n => n !== undefined && !index(n))) return false;
    if (log.liveStopped !== undefined && (!log.liveAdjusted || !index(log.liveStopped) || log.liveStopped < 1)) return false;
    const t = log.liveTarget;
    if (t === undefined) return true;
    if (!t || !log.liveAdjusted || !index(t.from) || t.from < 1 || manualEntry(log.contentKey)) return false;
    if (t.reps !== undefined) return t.weight === undefined && Number.isInteger(t.reps) && t.reps > 0;
    return log.loadMode !== "time" && validValue(t.weight);
  });
}

export function parseBackup(raw: unknown): { ok: true; data: BackupFile } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Файл пустой или это не JSON." };
  const o = raw as Partial<BackupFile>;
  if (o.version !== 1) return { ok: false, error: "Незнакомая версия резервной копии." };
  if (!o.program || typeof o.program !== "object" || !Array.isArray(o.program.workouts)) {
    return { ok: false, error: "В файле нет программы." };
  }
  if (!Array.isArray(o.sessions)) return { ok: false, error: "В файле нет списка тренировок." };
  for (const workout of o.program.workouts) {
    if (!workout || typeof workout.id !== "string" || !Array.isArray(workout.slots)) {
      return { ok: false, error: "Программа в файле повреждена." };
    }
  }
  const sessionIds = new Set<string>();
  for (const session of o.sessions) {
    if (!session || typeof session.id !== "string" || !session.id.trim() || sessionIds.has(session.id) ||
        (session.status !== "active" && session.status !== "done")) {
      return { ok: false, error: "История в файле повреждена." };
    }
    if (!validLiveFields(session)) return { ok: false, error: "Проверьте временные изменения нагрузки в копии." };
    sessionIds.add(session.id);
  }
  if (o.loadEntries !== undefined && !validLoadEntries(o.loadEntries, o.sessions)) {
    return { ok: false, error: "Проверьте записи нагрузки в копии. Есть ошибка в данных или повтор записи." };
  }
  return { ok: true, data: o as BackupFile };
}

export function toBackup(program: Program, sessions: Session[], loadEntries?: LoadEntry[]): BackupFile {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    program,
    sessions,
    ...(loadEntries === undefined ? {} : { loadEntries }),
  };
}
