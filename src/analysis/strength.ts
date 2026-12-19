import { musclesFor } from "../catalog";
import { localDay, shiftDay } from "../load-week";
import { manualEntry, performanceSets, plannedSetCount, priorFromLog } from "../logic";
import { MUSCLE_LABELS } from "../types";
import type { ExerciseLog, ExerciseSlot, LoadMode, LoggedSet, MuscleId, Program, Session } from "../types";

export interface StrengthPoint {
  id: string;
  date: string;
  /** External load, assistance or added weight only. Null for time. */
  weight: number | null;
  /** Sum of repetitions (seconds for time), taking the lower side per set. */
  reps: number;
  /** kg × repetitions for weight only, otherwise total repetitions or seconds, both sides. */
  volume: number;
  /** Smallest reported reserve, 4 denotes the diary's 4+ category. */
  rir: number;
  left: number | null;
  right: number | null;
  sets: number;
}
export interface Transition {
  slotId: string;
  name: string;
  segment: string;
  before: StrengthPoint;
  after: StrengthPoint;
  change: -1 | 0 | 1;
}
export interface ExerciseTrend {
  slotId: string;
  name: string;
  mode: LoadMode;
  unilateral: boolean;
  status: "up" | "down" | "plateau" | "decline" | "same" | "insufficient" | "deload";
  record: boolean;
  recordIds: string[];
  points: StrengthPoint[];
  segment: string;
  evidence: string[];
  reason: string;
  excluded: { id: string; date: string; reason: string }[];
  muscles: MuscleId[];
}
export interface MuscleTrend {
  id: MuscleId;
  name: string;
  sets: number;
  improved: number;
  declining: number;
  slotIds: string[];
}
export interface StrengthReport {
  exercises: ExerciseTrend[];
  muscles: MuscleTrend[];
  plan: {
    planned: number;
    completed: number;
    verifiable: number;
    matched: number;
    deloads: number;
    unknown: number;
    unconfirmed: number;
    excluded: number;
    sessionIds: string[];
  };
  transitions: Transition[];
}

type Attempt = {
  id: string;
  date: string;
  at: number;
  end: number;
  key: string;
  gymBlock: number;
  log: ExerciseLog;
  muscles: MuscleId[];
  count: number;
  completed: number;
  matched: number;
  deload: boolean;
  reason: string;
  point: StrengthPoint | null;
};

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const positive = (n: unknown): n is number => valid(n) && n > 0;
const kg = (mode: LoadMode, n: number | null) => mode === "bodyweight" && n === null ? 0 : n;

function attended(log: ExerciseLog, set: LoggedSet) {
  if (!set || !(log.unilateral ? positive(set.left?.reps) && positive(set.right?.reps) : positive(set.reps))) return false;
  return log.loadMode === "time" || valid(kg(log.loadMode, set.weight));
}

function verifiable(log: ExerciseLog) {
  return (log.loadMode === "time" || valid(kg(log.loadMode, log.plannedWeight))) &&
    (log.repsAreMax || valid(log.repMin) && positive(log.repMax) && log.repMax >= log.repMin);
}

function onPlan(log: ExerciseLog, set: LoggedSet) {
  const within = (n: number | null) => log.repsAreMax || (
    n !== null && valid(log.repMin) && positive(log.repMax) && n >= log.repMin && n <= log.repMax
  );
  return (log.loadMode === "time" || kg(log.loadMode, set.weight) === kg(log.loadMode, log.plannedWeight))
    && (log.unilateral ? within(set.left.reps) && within(set.right.reps) : within(set.reps));
}

function attempt(s: Session, date: string, gymBlock: number, log: ExerciseLog, slot?: ExerciseSlot): Attempt {
  const count = Array.isArray(s.queue) && s.queue.every(Boolean) ? plannedSetCount(s, log.slotId) : 0;
  const sets = Array.isArray(log.sets) ? log.sets : [];
  const completed = sets.slice(0, count).filter(set => attended(log, set));
  const editedAt = slot?.planEditedAt;
  const current = !editedAt || editedAt <= s.startedAt;
  // The historical log holds the content key, but not a copy of newer muscle overrides.
  const override = current && slot?.contentKey === log.contentKey && slot.name === log.name ? slot.muscleOverride : null;
  const muscles = musclesFor({ contentKey: log.contentKey, muscleOverride: override }).primary;
  const mode = log.loadMode;
  const key = JSON.stringify([s.workoutId, log.slotId, log.contentKey, log.name, log.group, log.letter,
    mode, log.unilateral, log.repMin, log.repMax, log.repsAreMax, count, log.increment, current]);
  const raw: Attempt = {
    id: s.id, date, at: s.startedAt, end: s.finishedAt ?? s.startedAt, key, gymBlock, log, count, muscles,
    completed: completed.length, matched: completed.filter(set => onPlan(log, set)).length,
    deload: !!s.deloadApplied, reason: "", point: null,
  };
  if (s.deloadApplied) raw.reason = "Разгрузка. Облегчённый план учтён отдельно от динамики.";
  else if (manualEntry(log.contentKey)) raw.reason = "Ручной учёт без силовой прогрессии.";
  else if (!count) raw.reason = "Нет сохранённого плана подходов.";
  else if (sets.length !== count || completed.length !== count) raw.reason = "Не все подходы, стороны или веса записаны.";
  else if (performanceSets(log).length !== count) raw.reason = "Не для всех подходов указан запас.";
  else if (log.deloadSkipped) raw.reason = "Прогрессия для этой записи отключена. Проверь план и подходы.";
  else if (!priorFromLog(log, count).signature) raw.reason = "Вес или назначение не позволяют сравнить подходы.";
  else if (log.techniqueStable !== true) raw.reason = "Стабильная техника не подтверждена.";
  else if (s.finishedAt == null || !Number.isFinite(s.startedAt) || s.startedAt > s.finishedAt) raw.reason = "Неизвестно время выполнения.";
  else {
    const perf = performanceSets(log);
    const weight = kg(mode, log.plannedWeight);
    const reps = perf.reduce((sum, set) => sum + set.reps, 0);
    const side = (id: "left" | "right") =>
      log.unilateral ? sets.reduce((sum, set) => sum + set[id].reps!, 0) : null;
    const left = side("left"), right = side("right");
    const total = left === null ? reps : left + right!;
    raw.point = {
      id: s.id, date, weight, reps, left, right, sets: count,
      volume: mode === "weight" ? total * weight! : total,
      rir: Math.min(...perf.map(set => set.rir)),
    };
  }
  return raw;
}

// Compare only unambiguous changes. More reps with less reserve or a trade
// between sides is not a like-for-like improvement. A higher RIR alone is
// useful context in the chart but isn't a result or a record.
function direction(before: StrengthPoint, after: StrengthPoint, mode: LoadMode): Transition["change"] | null {
  const weight = ((after.weight ?? 0) - (before.weight ?? 0)) * (mode === "assisted" ? -1 : 1);
  const reps = after.reps - before.reps;
  const left = (after.left ?? 0) - (before.left ?? 0);
  const right = (after.right ?? 0) - (before.right ?? 0);
  const reserve = after.rir - before.rir;
  if (!weight && !reps && !left && !right && !reserve) return 0;
  if ((weight > 0 || reps > 0) && weight >= 0 && reps >= 0 && left >= 0 && right >= 0 && reserve >= 0) return 1;
  if ((weight < 0 || reps < 0) && weight <= 0 && reps <= 0 && left <= 0 && right <= 0 && reserve <= 0) return -1;
  return null;
}

function describe(point: StrengthPoint, mode: LoadMode) {
  const value = (n: number) => String(n).replace(".", ",");
  const resistance = mode === "time" ? "" : mode === "bodyweight" && !point.weight ? "свой вес · " :
    (mode === "assisted" ? "помощь " : mode === "bodyweight" ? "+" : "") + value(point.weight!) + " кг · ";
  return resistance + value(point.reps) + (mode === "time" ? " с" : " повт.") +
    " · RIR " + (point.rir === 4 ? "4+" : value(point.rir));
}

function analyze(attempts: Attempt[], start: string, transitions: Transition[]): ExerciseTrend {
  const last = attempts.at(-1)!;
  const { name, slotId, loadMode: mode, unilateral } = last.log;
  const excluded = attempts.filter(a => a.date >= start && !a.point)
    .map(({ id, date, reason }) => ({ id, date, reason }));
  // There are two scopes. The chart may plot a change of weight. Cross-sport
  // observations always start over when resistance (including assistance) changes.
  let points: StrengthPoint[] = [];
  let segment = "";
  let boundary = "Нужна ещё одна сопоставимая запись.";
  const recordIds: string[] = [];
  const prior = new Map<string, StrengthPoint[]>();
  for (const [i, a] of attempts.entries()) {
    const previous = attempts[i - 1];
    const p = a.point;
    const changed = previous && previous.key !== a.key;
    const breakInGym = previous && previous.gymBlock !== a.gymBlock;
    const gap = previous && (breakInGym || shiftDay(previous.date, 28) < a.date);
    const overlap = previous && (previous.end > a.at || previous.end === a.end);
    if (!p || !previous?.point || changed || gap || overlap) {
      points = [];
      if (previous) boundary = breakInGym ? "В дневнике минимум две недели без зала. Нужна новая пара записей." :
        gap ? "Между записями упражнения больше четырёх недель. Нужна новая пара записей." :
        overlap ? "Время тренировок пересекается." :
        previous.deload ? "Первая запись после разгрузки." :
        changed ? "Назначение изменилось. Нужна ещё одна запись по новому плану." :
        "Предыдущая запись не подходит для сравнения. " + previous.reason;
    }
    const before = points.at(-1);
    if (!p || !before || before.weight !== p.weight) segment = JSON.stringify([slotId, a.id]);
    if (!p) continue;
    if (before && before.weight === p.weight) {
      const change = direction(before, p, a.log.loadMode);
      if (change !== null) transitions.push({ slotId, name: a.log.name, segment, before, after: p, change });
    }
    // Gaps and deloads reset streaks, not personal records. To set a new best
    // the result must beat every eligible result for the same prescription.
    const history = prior.get(a.key) ?? [];
    if (a.key === last.key && a.date >= start && before && history.every(old => direction(old, p, a.log.loadMode) === 1)) {
      recordIds.push(a.id);
    }
    history.push(p);
    prior.set(a.key, history);
    points.push(p);
  }

  const now = points.at(-1), prev = points.at(-2);
  const record = recordIds.includes(last.id);
  let status: ExerciseTrend["status"] = last.deload ? "deload" : "insufficient";
  let reason = last.reason || boundary;
  let evidence = attempts.slice(-2).map(a => a.id);
  if (last.reason) evidence = [last.id];
  if (now && prev) {
    const change = direction(prev, now, mode);
    const recent = points.slice(-4);
    const earlier = points.at(-3);
    // Use the same default ceiling as the diary's "max" progression rule.
    const ceiling = last.log.repsAreMax ? 15 : last.log.repMax;
    const plateau = recent.length === 4 && recent.every(p => direction(p, now, mode) === 0)
      && attempts.slice(-4).every(a => performanceSets(a.log).some(set => set.reps < ceiling));
    const decline = earlier && earlier.weight === prev.weight && prev.weight === now.weight &&
      direction(earlier, prev, mode) === -1 && change === -1;
    status = plateau ? "plateau" : decline ? "decline" : change === 1 ? "up" :
      change === -1 ? "down" : change === 0 ? "same" : "insufficient";
    const sample = points.slice(plateau ? -4 : decline ? -3 : -2);
    evidence = sample.map(p => p.id);
    if (record) evidence = prior.get(last.key)!.map(p => p.id);
    const first = sample[0];
    reason = plateau ? "Четыре раза подряд одинаковая сумма при том же минимальном запасе. " + describe(now, mode) :
      decline ? "Два снижения подряд при том же задании. " + sample.map(p => describe(p, mode)).join(" → ") :
      change === null ? "Изменились условия сравнения. " + describe(first, mode) + " → " + describe(now, mode) :
      change === 0 ? "Без изменений. " + describe(now, mode) :
      (record ? "Лучший результат по этому плану. " : "") + describe(first, mode) + " → " + describe(now, mode);
    if (unilateral) reason += ". В каждом подходе учтён меньший результат из двух сторон.";
  }
  return { slotId, name, mode, unilateral, status, record, recordIds, points, segment,
    evidence, reason, excluded, muscles: last.muscles };
}

/** Read-only report. Window = local dates of completed sessions, both inclusive.
 * Prior evidence is allowed before start; no session after end participates. */
export function strength(sessions: Session[], start: string, end: string, program?: Program): StrengthReport {
  const slots = new Map(program?.workouts.flatMap(w => w.slots.map(slot => [slot.id, slot] as const)));
  const grouped = new Map<string, Attempt[]>();
  const muscleMap = new Map<MuscleId, MuscleTrend>();
  const plan: StrengthReport["plan"] = { planned: 0, completed: 0, verifiable: 0, matched: 0, deloads: 0,
    unknown: 0, unconfirmed: 0, excluded: 0, sessionIds: [] };
  const seen = new Set<string>();
  const transitions: Transition[] = [];
  const exercises: ExerciseTrend[] = [];
  const ordered = sessions.filter(s => s.status === "done" && Number.isFinite(s.finishedAt ?? s.startedAt))
    .sort((a, b) => (a.finishedAt ?? a.startedAt) - (b.finishedAt ?? b.startedAt) || a.id.localeCompare(b.id));
  let previousDate = "", gymBlock = 0;
  for (const s of ordered) {
    const date = localDay(s.finishedAt ?? s.startedAt);
    if (date > end || seen.has(s.id)) continue;
    seen.add(s.id);
    if (previousDate && shiftDay(previousDate, 14) < date) gymBlock++;
    previousDate = date;
    if (date >= start) {
      plan.sessionIds.push(s.id);
      if (s.deloadApplied) plan.deloads++;
      if (!Array.isArray(s.exercises) || !s.exercises.length) plan.unknown++;
    }
    if (!Array.isArray(s.exercises)) continue;
    for (const log of s.exercises) {
      if (!log?.slotId) {
        if (date >= start) plan.unknown++;
        continue;
      }
      const a = attempt(s, date, gymBlock, log, slots.get(log.slotId));
      if (!grouped.has(log.slotId)) grouped.set(log.slotId, []);
      grouped.get(log.slotId)!.push(a);
      if (date < start) continue;
      plan.planned += a.count;
      plan.completed += a.completed;
      if (verifiable(log)) {
        plan.verifiable += a.count;
        plan.matched += a.matched;
      }
      if (!a.count) plan.unknown++;
      if (!a.point) plan.excluded++;
      if (!a.deload && !manualEntry(log.contentKey) && log.techniqueStable !== true) plan.unconfirmed++;
      for (const id of new Set(a.muscles)) {
        if (!muscleMap.has(id)) muscleMap.set(id, { id, name: MUSCLE_LABELS[id], sets: 0, improved: 0, declining: 0, slotIds: [] });
        const muscle = muscleMap.get(id)!;
        muscle.sets += a.completed;
        if (!muscle.slotIds.includes(log.slotId)) muscle.slotIds.push(log.slotId);
      }
    }
  }
  for (const list of grouped.values()) {
    const trend = analyze(list, start, transitions);
    if (list.at(-1)!.date < start) continue;
    exercises.push(trend);
    for (const id of new Set(trend.muscles)) {
      const muscle = muscleMap.get(id)!;
      if (trend.status === "up") muscle.improved++;
      if (trend.status === "decline") muscle.declining++;
    }
  }
  const muscles = [...muscleMap.values()].sort((a, b) => b.sets - a.sets);
  return { exercises, muscles, plan, transitions };
}
