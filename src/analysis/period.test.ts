import { describe, expect, it } from "vitest";
import { matchStats, removeLoadEntry, saveLoadEntry } from "../load-data";
import { loadRows, loadWeek, shiftDay, type LoadRow } from "../load-week";
import type { SportActivity } from "../types";
import { period, trend } from "./period";

const today = "2026-12-19"; // Saturday.
const day = (n: number) => shiftDay("2026-12-14", n);
function row(d: number, rpe: number | null = 5, minutes: number | null = 60, kind: LoadRow["kind"] = "gym"): LoadRow {
  return { date: day(d), id: kind + d, rpe, minutes, kind };
}

describe("elapsed days and aligned comparisons", () => {
  it("matches Monday through Saturday only, and leaves Sunday out of both totals", () => {
    const rows = [row(-7, 6), row(-2), row(-1, 10), row(0), row(5, 7), row(6, 10)];
    const report = period(rows, "week", today, today);
    expect(report).toMatchObject({
      partial: true, delta: 60,
      current: { start: day(0), end: day(5), count: 2, points: 720, emptyDays: 4 },
      previous: { start: day(-7), end: day(-2), count: 2, points: 660, emptyDays: 4 },
    });
    expect(report.current.days.map(d => d.date)).toEqual([0,1,2,3,4,5].map(day));
    expect(period(rows, "week", day(8), today)).toEqual(report);
    expect(period(rows, "week", day(0), day(0))).toMatchObject({ partial: true, delta: -60 });
  });

  it("uses the same totals as the calendar report for a complete historical week", () => {
    const rows = [row(7),row(6),row(4,4,25,"step"),row(4,2,45,"flexibility"),row(0),row(-1,8)];
    const { current, partial, previous } = period(rows, "week", day(2), day(10));
    const old = loadWeek(rows, day(2), day(10));
    expect(partial).toBe(false);
    expect(current).toMatchObject({ rows: old.rows, kinds: old.kinds, points: old.points, minutes: old.minutes });
    expect(current.days).toEqual(old.days.map(({ label: _label, ...rest }) => rest));
    expect(current).toMatchObject({ count: 4, rated: 4, emptyDays: 4, peakShare: 300 / 790, peakDate: day(6) });
    expect(previous.end).toBe(day(-1));
  });

  it("uses adjacent, non-overlapping 7-day windows for both present and historical rolling totals", () => {
    const rows = [row(-9), row(-8), row(-2), row(-1), row(5), row(6)];
    const report = period(rows, "rolling", today, today);
    expect(report).toMatchObject({
      partial: false, delta: 0,
      current: { start: day(-1), end: day(5), points: 600 },
      previous: { start: day(-8), end: day(-2), points: 600 },
    });
    expect(period(rows, "rolling", day(-2), today).current).toEqual(report.previous);
  });

  it.each([
    ["2024-02-18", "2024-01-01", "2024-01-18", true, 18, 18],
    ["2024-02-29", "2024-01-01", "2024-01-31", false, 29, 31],
    ["2024-03-30", "2024-02-01", "2024-02-29", true, 30, 29],
    ["2026-01-01", "2025-12-01", "2025-12-01", true, 1, 1],
    ["2026-05-31", "2026-04-01", "2026-04-30", false, 31, 30],
    ["2026-08-31", "2026-07-01", "2026-07-31", false, 31, 31],
  ] as const)("handles civil months ending on %s", (date, start, end, partial, days, otherDays) => {
    const rows = [{ ...row(0), date }, { ...row(1, 6), date: start }];
    const report = period(rows, "month", date, date);
    expect(report).toMatchObject({ partial, previous: { start, end }, current: { end: date } });
    expect(report.current.days).toHaveLength(days);
    expect(report.previous.days).toHaveLength(otherDays);
    expect(report.delta).toBe(days === otherDays ? -60 : null);
  });

  it("rejects invalid civil dates instead of silently normalizing to another period", () => {
    expect(() => period([], "month", "2025-02-29", today)).toThrow(RangeError);
    expect(() => trend([], "2026-13-01", 4, "week")).toThrow(RangeError);
  });
});

describe("quality, concentration and consecutive days", () => {
  it("uses the latest longest run, even if there were multiple hard sessions per day", () => {
    const rows = [row(-1,9),row(0,7),row(0,8,42,"squash"),row(1,8),row(2,null),row(3,7),row(4,10),row(5,6)];
    const { current } = period(rows,"week",today,today);
    expect(current).toMatchObject({ count: 7, rated: 6, emptyDays: 0, heavyRun: 2,
      heavyDates: [day(3), day(4)], peakShare: null, peakDate: null });
    expect(period(rows, "rolling", today, today).current.heavyDates).toEqual([-1,0,1].map(day));
  });

  it("uses the highest combined day, not the largest session, and preserves fractions", () => {
    const rows = [row(1,3,30,"flexibility"),row(1,6,45,"step"),row(2,5,65,"squash")];
    expect(period(rows, "week", today, today).current).toMatchObject({
      peakShare: 360 / 685, peakDate: day(1), heavyDates: [], heavyRun: 0, emptyDays: 4,
    });
  });

  it("never interprets an empty window, missing effort or missing duration as measured zero", () => {
    expect(period([], "week", today, today)).toMatchObject({ delta: null, current: {
      count: 0, emptyDays: 6, peakShare: null, peakDate: null, points: null, heavyRun: 0,
    } });
    for (const missing of [row(2,null), row(2,8,null)]) {
      const now = period([row(-7), row(0), missing],"week", today, today);
      expect(now).toMatchObject({delta: null, current: { points: 300, rated: 1, count: 2, peakShare: null }});
      expect(now.current.missingMinutes).toBe(missing.minutes === null ? 1 : 0);
      expect(now.current.heavyRun).toBe(missing.rpe === null ? 0 : 1);
    }
    expect(period([row(-7,null),row(-6),row(0)],"week",today,today).delta).toBeNull();
    expect(period([row(0)],"week",today,today).delta).toBeNull();
  });

  it("honors per-match times and propagates edits and deletion without changing earlier reports", () => {
    const event = { format: "tournament" as const, durations: [12, null, 36] };
    const sport: SportActivity = { id: "event", kind: "squash", date: today, rpe: 8, minutes: matchStats(event).minutes, event };
    const history = [sport];
    const before = period(loadRows([], history), "week", today, today);
    const fixed = { ...event, durations: [12, 21, 36] };
    const after = saveLoadEntry(history, { ...sport, date: day(3), event: fixed, minutes: matchStats(fixed).minutes }, []);
    const adjusted = period(loadRows([], after), "week", today, today);
    const erased = removeLoadEntry(after, "squash", sport.id);
    expect(period(loadRows([], erased), "week", today, today).current.count).toBe(0);
    expect(adjusted.current).toMatchObject({ count: 1, points: 552, matches: 3, estimatedMatches: 0, peakDate: day(3) });
    expect(before.current).toMatchObject({ count: 1, points: 544, matches: 3, estimatedMatches: 1, peakDate: today });
    expect(before.current.days.at(-1)?.estimatedMatches).toBe(1);
    expect(before.current.kinds[0].estimatedMatches).toBe(1);
  });
});

describe("historical series", () => {
  it.each(["week","rolling","month"] as const)("keeps %s spans chronological, adjacent and cut off on the anchor", mode => {
    for (const count of [4,8,12] as const) {
      const series = trend([row(6),row(5),row(-1),row(-13)],today,count,mode);
      expect(series).toHaveLength(count);
      expect(series.at(-1)?.end).toBe(today);
      expect(series.at(-1)?.days).toHaveLength(mode === "week" ? 6 : mode === "month" ? 19 : 7);
      expect(series.reduce((n,s) => n + s.count, 0)).toBe(3);
      for (let i = 1; i < series.length; i++) {
        expect(series[i].start).toBe(shiftDay(series[i-1].end, 1));
      }
    }
  });

  it.each(["2024-03-11","2025-11-02","2027-01-01"])("crosses DST and year boundaries at %s", end => {
    const dates = trend([],end,12,"rolling").flatMap(s => s.days.map(d => d.date));
    expect(new Set(dates).size).toBe(84);
    expect(dates[0]).toBe(shiftDay(end,-83));
    expect(dates.at(-1)).toBe(end);
  });
});
