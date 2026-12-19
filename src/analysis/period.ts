import { isDayKey } from "../load-data";
import { HARD_RPE, localDay, monday, noon, shiftDay, totals, type LoadRow } from "../load-week";

export type PeriodMode = "week" | "rolling" | "month";
type Aggregate = ReturnType<typeof totals> & { rows: LoadRow[] };
export type Day = Aggregate & { date: string };
export type Kind = Aggregate & { kind: LoadRow["kind"] };
export type Span = Aggregate & {
  start: string;
  end: string;
  days: Day[];
  kinds: Kind[];
  heavyRun: number;
  heavyDates: string[];
  emptyDays: number;
  peakShare: number | null;
  peakDate: string | null;
};
export interface PeriodReport {
  current: Span;
  previous: Span;
  /** Signed difference in session-RPE units. Null when comparison is unavailable. */
  delta: number | null;
  /** Current calendar window has days after the cut-off. */
  partial: boolean;
}

const first = (date: string) => date.slice(0, 8) + "01";
const earlier = (a: string, b: string) => a < b ? a : b;

// All bounds are inclusive local days. Walk by civil dates, never in 24h steps.
function bounds(mode: PeriodMode, anchor: string) {
  if (!isDayKey(anchor)) throw new RangeError("Invalid report date");
  if (mode === "rolling") return { start: shiftDay(anchor, -6), end: anchor };
  if (mode === "week") {
    const start = monday(anchor);
    return { start, end: shiftDay(start, 6) };
  }
  const start = first(anchor);
  const last = noon(start);
  return { start, end: localDay(last.setMonth(last.getMonth() + 1, 0)) };
}

function span(all: LoadRow[], start: string, end: string): Span {
  const byDate = new Map<string, LoadRow[]>();
  for (let date = start; date <= end; date = shiftDay(date, 1)) {
    byDate.set(date, []);
    if (date === end) break;
  }
  // loadRows already validates and orders the history. Preserve its row references.
  const rows = all.filter(row => byDate.has(row.date));
  const byKind = new Map<LoadRow["kind"], LoadRow[]>();
  for (const row of rows) {
    byDate.get(row.date)!.push(row);
    if (!byKind.has(row.kind)) byKind.set(row.kind, []);
    byKind.get(row.kind)!.push(row);
  }
  const total = totals(rows);
  const days = Array.from(byDate, ([date, items]) => ({ date, rows: items, ...totals(items) }));
  const kinds = Array.from(byKind, ([kind, items]) => ({ kind, rows: items, ...totals(items) }))
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  let run = 0, heavyRun = 0, until = 0, emptyDays = 0;
  let peak: Day | undefined;
  for (const [i, day] of days.entries()) {
    if (!day.count) emptyDays++;
    const hard = day.rows.some(r => r.rpe !== null && r.rpe >= HARD_RPE);
    run = hard ? run + 1 : 0;
    if (run >= heavyRun) {
      heavyRun = run;
      until = i + 1;
    }
    if (day.points !== null && day.points >= (peak?.points ?? 0)) peak = day;
  }
  const peakShare = total.rated === total.count && total.points && peak?.points
    ? peak.points / total.points : null;
  return {
    ...total, rows, start, end, days, kinds, heavyRun, emptyDays,
    heavyDates: days.slice(until - heavyRun, until).map(d => d.date),
    peakShare, peakDate: peakShare === null ? null : peak!.date,
  };
}

export function period(rows: LoadRow[], mode: PeriodMode, anchor: string, today: string): PeriodReport {
  if (!isDayKey(today) || !isDayKey(anchor)) throw new RangeError("Invalid report date");
  const window = bounds(mode, earlier(anchor, today));
  const partial = window.end > today;
  const current = span(rows, window.start, earlier(window.end, today));
  const prior = bounds(mode, shiftDay(window.start, -1));
  // An unfinished calendar period can only be compared with the same elapsed
  // dates. Never let a shorter previous month spill over into the current one.
  const end = partial ? earlier(prior.end, shiftDay(prior.start, current.days.length - 1)) : prior.end;
  const previous = span(rows, prior.start, end);
  const comparable = current.days.length === previous.days.length &&
    current.rated === current.count && previous.rated === previous.count;
  const delta = comparable && current.points !== null && previous.points !== null
    ? current.points - previous.points : null;
  return { current, previous, delta, partial };
}

/** Oldest first. Only the newest column may be an unfinished calendar window. */
export function trend(rows: LoadRow[], end: string, count: 4 | 8 | 12, mode: PeriodMode): Span[] {
  const series: Span[] = [];
  let cursor = end;
  for (let i = 0; i < count; i++) {
    const { start } = bounds(mode, cursor);
    series.push(span(rows, start, cursor));
    cursor = shiftDay(start, -1);
  }
  return series.reverse();
}
