import { HARD_RPE, loadRows, localDay, shiftDay, sportNames, totals, units, type LoadRow } from "../load-week";
import { manualEntry, slotLabel } from "../logic";
import type { LoadEntry, Program, Session } from "../types";
import { strength, type StrengthReport, type Transition } from "./strength";

export const patternNote = "Для сквоша, степа и гибкости известны только даты. Дни без записей не считаем отдыхом. На результат могут влиять порядок тренировок, сон и другие факторы.";

export interface PatternCase {
  date: string;
  id: string;
  priorDate: string;
  priorId: string;
  change: "up" | "same" | "down";
  rows: LoadRow[];
  context: string;
  value?: number;
}

export interface Group {
  label: string;
  n: number;
  down: number;
  cases: PatternCase[];
}

export interface Pattern {
  key: string;
  slotId: string;
  name: string;
  title: string;
  ready: boolean;
  text: string;
  detail: string;
  exposed: Group;
  control: Group;
  median: number | null;
}

// Display guardrails for exploratory counts, not confidence or physiological cutoffs.
const MIN_CASES = 5;
const HARD_SQUASH = (r: LoadRow) => r.kind === "squash" && (r.rpe ?? 0) >= HARD_RPE;
const TOURNAMENT = (r: LoadRow) => r.kind === "squash" && r.event?.format === "tournament";

interface Question {
  key: string;
  title: string;
  days: number[];
  labels: [string, string];
  rule: string;
  // A boolean gives a fixed contrast. A number is compared with this slot's median.
  measure: (rows: LoadRow[], yesterday: LoadRow[]) => boolean | number | null;
  format?: (value: number) => string;
}

function lagged(isTournament: boolean, earlier: boolean): Question {
  const has = isTournament ? TOURNAMENT : HARD_SQUASH;
  const type = isTournament ? "Турнир" : "Тяжёлый сквош";
  return {
    key: (isTournament ? "tournament" : "squash") + (earlier ? "-2-3" : "-1"),
    title: type + (earlier ? " за 2–3 дня" : " накануне"),
    days: earlier ? [-3, -2] : [-1],
    labels: [type, "Другие занятия"],
    rule: (isTournament ? "Клубный день не считаем турниром." : "Считаем сквош тяжёлым при усилии от " + HARD_RPE + " из 10.") +
      (earlier ? " Исключаем случаи с такой же записью накануне." : "") +
      " Сравниваем с тем же интервалом, когда записаны только другие занятия.",
    measure: (rows, yesterday) => earlier && yesterday.some(has) ? null : rows.some(has),
  };
}

function combo(first: "squash" | "step", second: "step" | "flexibility"): Question {
  const base = sportNames[first], other = sportNames[second].toLowerCase();
  return {
    key: first + "-" + second,
    title: base + " и " + other,
    labels: [base + " и " + other, "Только " + base.toLowerCase()],
    days: [-2, -1],
    rule: "За два предыдущих дня записаны оба вида или только первый. Третий вид занятия исключает сравнение.",
    measure: rows => !rows.some(r => r.kind === first) || rows.some(r => r.kind !== first && r.kind !== second)
      ? null : rows.some(r => r.kind === second),
  };
}

function numeric(weekly: boolean): Question {
  return {
    key: weekly ? "week-share" : "day-load",
    title: weekly ? "Распределение за 7 дней" : "Нагрузка накануне",
    days: weekly ? [-7, -6, -5, -4, -3, -2, -1] : [-1],
    labels: ["Выше медианы", "На уровне или ниже"],
    rule: (weekly
      ? "Доля самого нагруженного дня за предыдущие 7 дней. Нужны записи хотя бы в три дня."
      : "Сумма минут × RPE за предыдущий день.") +
      " Берём только интервалы с оценкой всех занятий и без расчётного времени матчей.",
    measure: rows => {
      const t = totals(rows);
      if (t.rated !== t.count || t.estimatedMatches || !t.points) return null;
      if (!weekly) return t.points;
      const days = new Map<string, number>();
      for (const row of rows) days.set(row.date, (days.get(row.date) ?? 0) + units(row)!);
      return days.size < 3 ? null : Math.max(...days.values()) / t.points;
    },
    format: value => weekly
      ? (100 * value).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + "%"
      : value.toLocaleString("ru-RU") + " ед.",
  };
}

const questions: Question[] = [
  lagged(false, false), lagged(false, true), lagged(true, false), lagged(true, true),
  {
    key: "tournament-next", title: "За 1–2 дня до турнира", days: [1, 2],
    labels: ["До турнира", "До других занятий"],
    rule: "Только завершённые интервалы. Сравниваем с двумя последующими днями, когда записаны другие занятия без турнира.",
    measure: rows => rows.some(TOURNAMENT),
  },
  numeric(false), numeric(true), combo("squash", "step"), combo("squash", "flexibility"), combo("step", "flexibility"),
];

function medianOf(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

function group(label: string, cases: PatternCase[]): Group {
  return { label, cases, n: cases.length, down: cases.filter(c => c.change === "down").length };
}

function activity(row: LoadRow) {
  const name = TOURNAMENT(row) ? "Турнир" : row.event?.format === "club" ? "Клубный день" : sportNames[row.kind];
  return name + (row.rpe == null ? " без RPE" : " " + row.rpe + "/10") +
    (row.event?.durations.includes(null) ? " (время примерное)" : "");
}

type Dated = { pair: Transition; days: Map<number, LoadRow[]> };

function compare(q: Question, name: string, slotId: string, visits: Dated[]): Pattern {
  const observations: { sample: PatternCase; value: number | boolean }[] = [];
  const used = new Set<string>();
  for (const {pair, days} of visits) {
    if (!q.days.every(d => days.has(d))) continue;
    const rows = q.days.flatMap(d => days.get(d) ?? []);
    if (!rows.length || rows.some(r => used.has(r.date))) continue;
    const value = q.measure(rows, days.get(-1) ?? []);
    if (value == null) continue;
    // Never count one event or a shared week repeatedly in a single comparison.
    rows.forEach(r => used.add(r.date));
    const sample: PatternCase = {
      id:pair.after.id, date:pair.after.date, priorId:pair.before.id, priorDate:pair.before.date, rows,
      change: pair.change < 0 ? "down" : pair.change > 0 ? "up" : "same",
      context: typeof value === "number" ? q.format!(value) : rows.map(activity).join(" · "),
    };
    if (typeof value === "number") sample.value = value;
    observations.push({ sample, value });
  }
  const median = medianOf(observations.flatMap(o => typeof o.value === "number" ? [o.value] : []));
  const a: PatternCase[] = [], b: PatternCase[] = [];
  for (const {sample, value} of observations) {
    const exposed = typeof value === "number" ? value > median! : value;
    (exposed ? a : b).push(sample);
  }
  const exposed = group(q.labels[0], a), control = group(q.labels[1], b);
  const enough = Math.min(a.length, b.length) >= MIN_CASES;
  const ready = enough && a[0].date < b[b.length - 1].date && b[0].date < a[a.length - 1].date;
  const text = !enough
    ? "Мало данных. В группах " + exposed.n + " и " + control.n + ", нужно хотя бы по " + MIN_CASES + "."
    : !ready ? "Группы относятся к разным периодам. Данных для сравнения пока недостаточно."
    : exposed.label + " — " + exposed.down + " из " + exposed.n + " с результатом ниже. " +
      control.label + " — " + control.down + " из " + control.n + ".";
  const detail = q.rule + (median == null ? "" : " Медиана по этим наблюдениям — " + q.format!(median) + ".") +
    " Снижение считаем относительно предыдущего сопоставимого результата. Исключаем дни зала с другими занятиями. " +
    "Каждую запись за выбранный интервал учитываем один раз.";
  return { key:q.key, name, slotId, title:q.title, ready, text, detail, exposed, control, median };
}

/** A supplied report must cover at least the same 26-week window and end date. */
export function patterns(sessions: Session[], entries: LoadEntry[], end: string, program?: Program,
                         report?: StrengthReport): Pattern[] {
  const start = shiftDay(end, 1 - 26 * 7);
  const stats = report ?? strength(sessions, start, end, program);
  const calendar = new Map<string, LoadRow[]>();
  for (const row of loadRows(sessions, entries)) {
    if (row.date < start || row.date > end) continue;
    const {kind, id, date, minutes, rpe, event} = row;
    const rows = calendar.get(date) ?? [];
    rows.push({kind, id, date, minutes, rpe, event});
    calendar.set(date, rows);
  }
  const starts = new Map(sessions.map(s => [s.id, localDay(s.startedAt)]));
  const latest = new Map<string, { at:number; manual:boolean; label:string }>();
  for (const session of sessions) {
    if (session.status !== "done" || !Array.isArray(session.exercises)) continue;
    const at = session.finishedAt ?? session.startedAt;
    if (!Number.isFinite(at)) continue;
    const date = localDay(at);
    if (date < start || date > end) continue;
    for (const log of session.exercises) {
      if (!log?.slotId || (latest.get(log.slotId)?.at ?? -Infinity) >= at) continue;
      latest.set(log.slotId, { at, manual:manualEntry(log.contentKey), label:session.workoutName + " · " + slotLabel(log) });
    }
  }
  // An overnight gym visit can overlap the sports of the supposed previous day.
  const clear = (point: Transition["after"]) =>
    starts.get(point.id) === point.date && calendar.get(point.date)?.length === 1;
  const segments = new Map(stats.exercises.map(e => [e.slotId, e.segment]));
  const bySlot = new Map<string, Dated[]>();
  const windows = new Map<string, Map<number, LoadRow[]>>();
  for (const pair of stats.transitions) {
    if (segments.get(pair.slotId) !== pair.segment || pair.before.date < start ||
        pair.after.date > end || pair.before.date >= pair.after.date || !clear(pair.before) || !clear(pair.after)) continue;
    let days = windows.get(pair.after.date);
    if (!days) {
      days = new Map<number, LoadRow[]>();
      for (let d = -7; d <= 2; d++) {
        const date = shiftDay(pair.after.date, d);
        if (d && date >= start && date <= end) days.set(d, calendar.get(date) ?? []);
      }
      windows.set(pair.after.date, days);
    }
    const visits = bySlot.get(pair.slotId) ?? [];
    visits.push({pair, days});
    bySlot.set(pair.slotId, visits);
  }
  const names = new Map<string, number>();
  for (const {name} of stats.exercises) names.set(name, (names.get(name) ?? 0) + 1);
  const results = stats.exercises.flatMap(({name, slotId}) => {
    const slot = latest.get(slotId);
    if (!slot || slot.manual) return [];
    const label = names.get(name)! > 1 ? slot.label + " · " + name : name;
    const visits = (bySlot.get(slotId) ?? []).sort((a, b) => a.pair.after.date.localeCompare(b.pair.after.date));
    return questions.map(q => compare(q, label, slotId, visits));
  });
  // Rank by coverage only, never by the largest observed difference.
  const balance = (p: Pattern) => Math.min(p.exposed.n, p.control.n);
  return results.sort((a,b) => Number(b.ready) - Number(a.ready) || balance(b) - balance(a) ||
    b.exposed.n + b.control.n - a.exposed.n - a.control.n);
}
