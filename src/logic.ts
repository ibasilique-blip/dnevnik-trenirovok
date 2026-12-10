import type {
  BackupFile,
  CoachTag,
  ExerciseLog,
  ExerciseSlot,
  LibraryExercise,
  LoadMode,
  LoggedSet,
  Program,
  QueueStep,
  Session,
  Workout,
} from "./types";

export interface PerfSet {
  reps: number;
  rir: number;
  weight: number | null;
}

export interface PriorPoint {
  weight: number | null;
  minReps: number;
  missedBottom: boolean;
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

export function deloadWeight(weight: number | null, factor: number, step: number): number | null {
  if (weight == null || factor >= 0.999) return weight;
  return nudge(weight, -1, step > 0 ? step : 2.5);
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

export function performanceSets(log: {
  unilateral: boolean;
  sets: LoggedSet[];
}): PerfSet[] {
  const out: PerfSet[] = [];
  for (const set of log.sets) {
    if (log.unilateral) {
      const lr = set.left?.reps;
      const rr = set.right?.reps;
      if (lr == null && rr == null) continue;
      const reps = lr == null ? rr! : rr == null ? lr : Math.min(lr, rr);
      const rirs = [set.left?.rir, set.right?.rir].filter((x): x is number => x != null);
      const rir = rirs.length ? Math.min(...rirs) : 0;
      out.push({ reps, rir, weight: set.weight });
    } else if (set.reps != null) {
      out.push({ reps: set.reps, rir: set.rir ?? 0, weight: set.weight });
    }
  }
  return out;
}

function liftedWeight(sets: PerfSet[], planned: number | null): number | null {
  const ws = sets.map((s) => s.weight).filter((w): w is number => w != null);
  if (ws.length) return Math.min(...ws);
  return planned;
}

type Klass = "miss" | "top" | "barely" | "inrange";

function classify(sets: PerfSet[], repMin: number, repMax: number): Klass {
  if (sets.some((s) => s.reps < repMin)) return "miss";
  if (sets.every((s) => s.reps >= repMax && s.rir >= 1)) return "top";
  if (sets.some((s) => s.rir === 0) || sets.every((s) => s.reps <= repMin)) return "barely";
  return "inrange";
}

function stalled(minReps: number, weight: number | null, prior: PriorPoint[]): boolean {
  if (prior.length < 2) return false;
  const window = [...prior.slice(-2), { weight, minReps, missedBottom: false }];
  const w0 = window[0].weight;
  const sameW = window.every((p) => (p.weight == null && w0 == null) || p.weight === w0);
  if (!sameW) return false;
  if (window[1].minReps > window[0].minReps) return false;
  if (window[2].minReps > window[1].minReps) return false;
  return true;
}

function baseDecision(partial: Omit<Decision, "reason"> & { reason: string }): Decision {
  return partial;
}

export function decide(input: DecisionInput): Decision {
  const sets = input.sets.filter((s) => Number.isFinite(s.reps));
  const sameRange = {
    nextRepMin: input.repMin,
    nextRepMax: input.repMax,
    suggestReduce: false,
    suggestAddWeight: false,
    addWeightTo: null as number | null,
    minReps: null as number | null,
    missedBottom: false,
    usedWeight: liftedWeight(sets, input.weight),
  };

  if (!sets.length) {
    return baseDecision({
      ...sameRange,
      tag: "keep",
      nextWeight: input.weight,
      usedWeight: input.weight,
      reason: "Нет записанных подходов — план без изменений.",
    });
  }

  const minReps = Math.min(...sets.map((s) => s.reps));
  const used = liftedWeight(sets, input.weight);
  const inc = input.increment > 0 ? input.increment : 0;
  const prev = input.prior[input.prior.length - 1];
  const missedBottom =
    !input.repsAreMax && input.mode !== "bodyweight"
      ? sets.some((s) => s.reps < input.repMin)
      : !input.repsAreMax && sets.some((s) => s.reps < input.repMin);

  const twoMiss = missedBottom && !!prev?.missedBottom;
  const flat = stalled(minReps, used, input.prior);

  if (input.repsAreMax) {
    const anyZero = sets.some((s) => s.rir === 0);
    const dropped = !!prev && minReps < prev.minReps;
    const threshold = input.addWeightAt ?? 15;
    const allEasyEnough = sets.every((s) => s.rir >= 1);
    let tag: CoachTag = anyZero || dropped ? "consolidate" : "keep";
    let suggestAddWeight = false;
    let addWeightTo: number | null = null;
    let nextWeight = used != null && used > 0 ? used : null;
    let reason = prev
      ? minReps > prev.minReps
        ? `Повторов больше, чем в прошлый раз (${prev.minReps} → ${minReps}). Пока растём повторами.`
        : anyZero
          ? "Запас 0. Закрепляем и не гоним количество."
          : "Повторы на том же уровне. В следующий раз попробуйте на 1–2 больше."
      : "Первая запись. Дальше цель — спокойно прибавлять повторы.";

    if (allEasyEnough && !anyZero && minReps >= threshold) {
      tag = "increase";
      suggestAddWeight = true;
      addWeightTo = addStep(used ?? 0, inc || 2.5);
      if ((used ?? 0) === 0) nextWeight = null;
      reason = `Стабильно ${minReps} повторов с запасом. Можно добавить вес ${formatNum(addWeightTo)} кг и снова набирать повторы.`;
    }

    let suggestReduce = false;
    if (flat && tag !== "increase") {
      suggestReduce = true;
      if ((used ?? 0) > 0) {
        nextWeight = nudge(used!, -1, inc || 2.5);
        tag = "consolidate";
        reason = "Три тренировки без роста. Имеет смысл снизить вес примерно на 10% и собрать повторы заново.";
      } else {
        reason = "Три тренировки без роста повторов. Сделайте вариант проще или оставьте тот же объём ещё одну неделю.";
      }
    }

    return {
      tag,
      nextWeight,
      nextRepMin: input.repMin,
      nextRepMax: input.repMax,
      suggestReduce,
      suggestAddWeight,
      addWeightTo,
      reason,
      minReps,
      missedBottom: false,
      usedWeight: used,
    };
  }

  if (input.mode === "time") {
    const klass = classify(sets, input.repMin, input.repMax);
    let tag: CoachTag =
      klass === "top" ? "increase" : klass === "inrange" ? "keep" : "consolidate";
    let nextRepMin = input.repMin;
    let nextRepMax = input.repMax;
    let reason =
      klass === "top"
        ? "Удержания на верхней границе. Сдвигаем диапазон на 5 секунд."
        : klass === "miss"
          ? "Нижняя граница по времени не взята. Закрепляем."
          : klass === "barely"
            ? "На нижней границе или совсем без запаса. Закрепляем время."
            : "В диапазоне. В следующий раз подержите чуть дольше.";
    if (klass === "top") {
      nextRepMin += 5;
      nextRepMax += 5;
    }
    let suggestReduce = false;
    if ((twoMiss || (flat && tag !== "increase")) && klass !== "top") {
      suggestReduce = true;
      tag = "consolidate";
      nextRepMin = Math.max(5, input.repMin - 5);
      nextRepMax = Math.max(nextRepMin + 5, input.repMax - 5);
      reason = twoMiss
        ? "Два раза подряд ниже диапазона. Укорачиваем цель примерно на 5 секунд."
        : "Три тренировки без роста времени. Чуть упрощаем цель.";
    }
    return {
      tag,
      nextWeight: input.weight,
      nextRepMin,
      nextRepMax,
      suggestReduce,
      suggestAddWeight: false,
      addWeightTo: null,
      reason,
      minReps,
      missedBottom,
      usedWeight: used,
    };
  }

  const klass = classify(sets, input.repMin, input.repMax);
  let tag: CoachTag =
    klass === "top" ? "increase" : klass === "inrange" ? "keep" : "consolidate";
  let nextWeight = used;
  const assisted = input.mode === "assisted";
  const body = input.mode === "bodyweight";

  let reason = "";
  if (klass === "top") {
    if (used == null) {
      nextWeight = null;
      reason = "Верх диапазона есть, но вес не записан — впишите его, и в следующий раз добавим шаг.";
    } else if (assisted && used === 0) {
      tag = "keep";
      nextWeight = 0;
      reason = "Помощь уже 0. Дальше это обычные подтягивания — вес стека не уменьшается.";
    } else if (assisted) {
      nextWeight = Math.max(0, addStep(used, -inc));
      reason =
        nextWeight === 0
          ? "Все подходы на верхней границе, запас есть. Помощь уже можно убрать."
          : `Все подходы на верхней границе, запас ≥ 1. Помощь ${formatNum(used)} → ${formatNum(nextWeight)} кг. Повторы снова с нижней границы.`;
    } else if (body && (used ?? 0) === 0) {
      nextWeight = null;
      reason = "Верх диапазона с запасом. Можно добавить небольшой вес.";
    } else {
      nextWeight = addStep(used!, inc || 0);
      reason = `Все подходы на верхней границе, запас ≥ 1. Вес ${formatNum(used)} → ${formatNum(nextWeight)} кг. Следующий раз начните с нижней границы диапазона.`;
    }
  } else if (klass === "miss") {
    nextWeight = used;
    reason = "Нижняя граница диапазона не взята. Вес пока тот же, задача — добрать повторы.";
  } else if (klass === "barely") {
    nextWeight = used;
    reason = "Диапазон взят впритык или запас 0. Закрепляем вес, не добавляем.";
  } else {
    nextWeight = used;
    reason = "В диапазоне. Вес тот же — в следующий раз добавьте повторы.";
  }

  let suggestAddWeight = false;
  let addWeightTo: number | null = null;
  if (body && klass === "top" && (used ?? 0) === 0) {
    suggestAddWeight = true;
    addWeightTo = addStep(0, inc || 2.5);
    tag = "increase";
  }

  let suggestReduce = false;
  if ((twoMiss || (flat && tag !== "increase")) && klass !== "top" && used != null && !(body && used === 0)) {
    suggestReduce = true;
    tag = "consolidate";
    nextWeight = assisted ? nudge(used, 1, inc || 2.5) : nudge(used, -1, inc || 2.5);
    reason = twoMiss
      ? assisted
        ? `Две тренировки ниже диапазона. Помощь больше: ${formatNum(used)} → ${formatNum(nextWeight)} кг, чтобы добрать технику.`
        : `Две тренировки ниже диапазона. Снижаем вес примерно на 10%: ${formatNum(used)} → ${formatNum(nextWeight)} кг.`
      : assisted
        ? `Три тренировки без прогресса. Добавляем помощь: ${formatNum(used)} → ${formatNum(nextWeight)} кг.`
        : `Три тренировки без прогресса. Снижаем вес примерно на 10%: ${formatNum(used)} → ${formatNum(nextWeight)} кг.`;
  } else if ((twoMiss || flat) && body && (used ?? 0) === 0 && klass !== "top") {
    suggestReduce = true;
    reason = twoMiss
      ? "Два раза подряд ниже диапазона. Упростите вариант: меньшая амплитуда или опора."
      : "Три тренировки без прогресса. Оставьте тот же вариант, но уберите лишнюю спешку.";
  }

  if (used == null && klass !== "top") {
    nextWeight = null;
  }

  return {
    tag,
    nextWeight,
    nextRepMin: input.repMin,
    nextRepMax: input.repMax,
    suggestReduce,
    suggestAddWeight,
    addWeightTo,
    reason,
    minReps,
    missedBottom,
    usedWeight: used,
  };
}

export function priorFromLog(log: ExerciseLog): PriorPoint | null {
  if (log.minReps == null || log.deloadSkipped) return null;
  return { weight: log.usedWeight, minReps: log.minReps, missedBottom: log.missedBottom };
}

export function decideForLog(log: ExerciseLog, prior: PriorPoint[]): Decision {
  return decide({
    mode: log.loadMode,
    repMin: log.repMin,
    repMax: log.repMax,
    repsAreMax: log.repsAreMax,
    weight: log.plannedWeight,
    increment: log.increment,
    sets: performanceSets(log),
    prior,
  });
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
    planEditedAt: null,
  };
}

export function latestAppliedLog(sessions: Session[], slotId: string): ExerciseLog | null {
  const done = sessions
    .filter((s) => s.status === "done")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  for (const session of done) {
    const log = session.exercises.find((e) => e.slotId === slotId && !e.deloadSkipped && e.tagAfter);
    if (log) return log;
  }
  return null;
}

export function restoreSlotFromHistory(slot: ExerciseSlot, sessions: Session[]): ExerciseSlot {
  if (slot.planEditedAt) {
    const latest = sessions
      .filter((s) => s.status === "done")
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))[0];
    if (!latest || slot.planEditedAt > (latest.finishedAt ?? 0)) return slot;
  }
  const log = latestAppliedLog(sessions, slot.id);
  if (!log) {
    return {
      ...slot,
      weight: slot.seedWeight,
      coachTag: slot.seedTag,
      repMin: slot.seedRepMin,
      repMax: slot.seedRepMax,
      planEditedAt: null,
    };
  }
  return slotAfterLog(slot, log);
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

export function priorsForSlot(sessions: Session[], slotId: string, before: number): PriorPoint[] {
  return sessions
    .filter((s) => s.status === "done" && (s.finishedAt ?? 0) < before)
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
    .map((s) => s.exercises.find((e) => e.slotId === slotId))
    .map((log) => (log ? priorFromLog(log) : null))
    .filter((p): p is PriorPoint => p != null);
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
    const prior = priorsForSlot(history, log.slotId, now);
    const decision = decideForLog(log, prior);
    const hasWork = performanceSets(log).length > 0;
    const edited = overrideMap.has(log.slotId)
      ? overrideMap.get(log.slotId)!
      : hasWork
        ? decision.nextWeight
        : log.plannedWeight;
    const applied = applyDecision(log, decision, edited ?? null, session.deloadApplied || !hasWork);
    if (!hasWork) {
      return { ...applied, deloadSkipped: true, tagAfter: log.tagAfter, reason: "Подходы не записаны." };
    }
    return applied;
  });

  const finished: Session = {
    ...session,
    status: "done",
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
  if (deload) {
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
  const others = history.filter((s) => s.id !== session.id);
  const logs = session.exercises.map((log) => {
    const prior = priorsForSlot(others, log.slotId, session.finishedAt ?? session.startedAt);
    const decision = decideForLog(log, prior);
    const hasWork = performanceSets(log).length > 0;
    if (!hasWork || session.deloadApplied) {
      return { ...log, deloadSkipped: true, reason: session.deloadApplied ? log.reason : "Подходы не записаны." };
    }
    const applied = applyDecision(log, decision, decision.nextWeight, false);
    return applied;
  });
  const nextSession: Session = { ...session, exercises: logs };
  const merged = others.concat(nextSession);
  const workouts = program.workouts.map((w) => ({
    ...w,
    slots: w.slots.map((slot) => restoreSlotFromHistory(slot, merged)),
  }));
  return { session: nextSession, program: { ...program, workouts } };
}

export function createSession(program: Program, workoutId: string, id: string, now = Date.now()): Session {
  const workout = program.workouts.find((w) => w.id === workoutId);
  if (!workout) throw new Error("Нет такой тренировки");
  const deload = program.deload;
  const slots = workout.slots.map((slot) => {
    const sets = deload ? deloadSets(slot.sets, deload.setFactor) : slot.sets;
    const weight =
      deload && deload.weightFactor < 0.999
        ? deloadWeight(slot.weight, deload.weightFactor, slot.increment)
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
  for (const session of o.sessions) {
    if (!session || typeof session.id !== "string" || (session.status !== "active" && session.status !== "done")) {
      return { ok: false, error: "История в файле повреждена." };
    }
  }
  return { ok: true, data: o as BackupFile };
}

export function toBackup(program: Program, sessions: Session[]): BackupFile {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    program,
    sessions,
  };
}
