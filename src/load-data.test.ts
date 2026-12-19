import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MATCH_MINUTES, isDayKey, matchStats, readLoadEntries, removeLoadEntry, restoredLoad, saveLoadEntry, validLoadEntries } from "./load-data";
import { createSession, parseBackup, toBackup } from "./logic";
import { createSeedProgram } from "./seed";
import type { GymRating, LoadEntry, Session, SportActivity } from "./types";

const program = createSeedProgram(1);
const active = createSession(program, program.workouts[0].id, "active", 1);
const done: Session = { ...active, id: "a", status: "done", finishedAt: 60 * 60000 };
const sessions = [done, active];
const gym: GymRating = { id: "a", kind: "gym", minutes: 60, rpe: 8 };
const sport: SportActivity = { id: "a", kind: "squash", date: "2026-12-18", minutes: 90, rpe: 7, note: "Матч" };
const entries: LoadEntry[] = [gym, sport];

describe("sports and completed workouts", () => {
  it("accepts calendar days independently of time zone and rejects impossible dates", () => {
    expect(isDayKey("2024-02-29")).toBe(true);
    for (const date of ["2026-02-29", "2026-04-31", "2026-1-2", "2026-13-01", "0000-01-01", "2026-01-01Z", 1, null]) {
      expect(isDayKey(date)).toBe(false);
    }
  });

  it("accepts both RPE and duration boundaries and several activities on one day", () => {
    expect(validLoadEntries([...entries, { ...sport, id: "b", kind: "step", minutes: 1, rpe: 1 },
      { ...sport, id: "c", kind: "flexibility", minutes: 1440, rpe: 10 }], sessions)).toBe(true);
  });

  it("does not silently coerce malformed data from JSON", () => {
    for (const patch of [{ minutes: 0 }, { minutes: 1441 }, { minutes: 1.2 }, { minutes: "60" }, { rpe: 0 },
      { rpe: 11 }, { rpe: 2.5 }, { rpe: NaN }, { rpe: null }, { id: " " }, { kind: "other" },
      { date: "2026-02-29" }, { note: [] }]) {
      expect(validLoadEntries([{ ...sport, ...patch }], sessions)).toBe(false);
    }
  });

  it("rejects duplicate, missing, ambiguous and in-progress references", () => {
    for (const data of [[sport, { ...sport, kind: "step" }], [gym, gym], [{ ...gym, id: active.id }],
      [{ ...gym, id: "missing" }], [null], {}, null]) {
      expect(parseBackup({ ...toBackup(program, sessions), loadEntries: data }).ok).toBe(false);
    }
    expect(validLoadEntries([gym], [done, done])).toBe(false);
    expect(parseBackup(toBackup(program, [done, done])).ok).toBe(false);
    expect(parseBackup(toBackup(program, [{ ...done, id: " " }])).ok).toBe(false);
    expect(saveLoadEntry(entries, { ...gym, id: active.id }, sessions)).toBe(entries);
  });

  it("salvages valid stored activities without importing the same damaged file", () => {
    const damaged = [{ ...gym, id: "gone" }, sport, { ...sport, kind: "step" }, false, gym];
    expect(readLoadEntries(damaged, sessions)).toEqual([sport, gym]);
    expect(parseBackup({ ...toBackup(program, sessions), loadEntries: damaged }).ok).toBe(false);
  });

  it("keeps IDs separate across gym and other sports, also on kind change and delete", () => {
    const saved = saveLoadEntry(saveLoadEntry([], gym, sessions), sport, sessions);
    const before = JSON.stringify({ program, sessions, saved });
    const step = { ...sport, kind: "step" as const };
    const updated = saveLoadEntry(saved, step, sessions);
    expect(updated).toEqual([gym, step]);
    expect(removeLoadEntry(updated, "gym", done.id)).toEqual([step]);
    expect(removeLoadEntry(updated, "step", step.id)).toEqual([gym]);
    expect(saveLoadEntry(updated, { ...gym, minutes: 45 }, sessions)).toEqual([{ ...gym, minutes: 45 }, step]);
    expect(JSON.stringify({ program, sessions, saved })).toBe(before);
  });

  it("round-trips new backups, including deliberate empty arrays", () => {
    for (const list of [entries, []]) {
      const backup = toBackup(program, sessions, list);
      const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
      expect(parsed).toEqual({ ok: true, data: backup });
      if (parsed.ok) expect(restoredLoad(parsed.data, entries)).toEqual(list);
    }
  });

  it("keeps sports on legacy restore and only carries ratings for surviving gym sessions", () => {
    const old = toBackup(program, sessions);
    expect(old).not.toHaveProperty("loadEntries");
    expect(parseBackup(old).ok).toBe(true);
    expect(restoredLoad(old, entries)).toEqual(entries);
    expect(restoredLoad({ ...old, sessions: [active] }, entries)).toEqual([sport]);
  });
});

describe("squash events", () => {
  const tournament: SportActivity = {
    ...sport, event: { format: "tournament", durations: [12, null, 28, null] }, minutes: 80,
  };

  it.each(["tournament", "club"] as const)("uses 20 minutes per unmeasured match for %s", format => {
    expect(DEFAULT_MATCH_MINUTES).toBe(20);
    const event = { format, durations: [null, null, null] };
    expect(matchStats(event)).toEqual({ count: 3, minutes: 60, estimated: 3 });
    expect(validLoadEntries([{ ...sport, minutes: 60, event }], [])).toBe(true);
  });

  it("uses exact times even outside the usual range and tracks unknown matches independently", () => {
    const durations = [8, 20, 39, null];
    const stats = matchStats({ format: "club", durations });
    expect(stats).toEqual({ count: 4, minutes: 87, estimated: 1 });
    expect(durations).toEqual([8, 20, 39, null]);
    expect(matchStats({ format: "club", durations: [8, 20, 39, 20] }))
      .toEqual({ count: 4, minutes: 87, estimated: 0 });
  });

  it("preserves known and estimated slots, notes and existing 45-minute records in backups", () => {
    const legacy = { ...sport, id: "old", minutes: 45, note: "Турнир · три матча" };
    const list = [gym, legacy, tournament];
    const backup = toBackup(program, sessions, list);
    const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(parsed).toEqual({ ok: true, data: backup });
    expect(readLoadEntries(list, sessions)).toEqual(list);
    expect(restoredLoad(toBackup(program, sessions), list)).toEqual(list);
    expect(legacy).not.toHaveProperty("event");
  });

  it("updates duration and format in place, permits switching back to timed work and deleting the event", () => {
    const changed: SportActivity = {
      ...tournament, minutes: 63, event: { format: "club", durations: [12, 23, 28] },
    };
    const saved = saveLoadEntry([gym, tournament], changed, sessions);
    expect(saved).toEqual([gym, changed]);
    expect(saveLoadEntry(saved, sport, sessions)).toEqual([gym, sport]);
    expect(removeLoadEntry(saved, "squash", changed.id)).toEqual([gym]);
  });

  it("rejects inconsistent totals, waiting time, invalid formats and events attached to other sports", () => {
    for (const patch of [
      { minutes: 81 }, { minutes: 120 }, { kind: "gym" }, { kind: "flexibility" }, { kind: "step" },
      { event: null }, { event: {} }, { event: { format: "friendly", durations: [80] } },
      { event: { format: "tournament", durations: "80" } },
    ]) {
      const bad = { ...tournament, ...patch };
      expect(parseBackup({ ...toBackup(program, sessions), loadEntries: [bad] }).ok).toBe(false);
      expect(readLoadEntries([bad, sport], sessions)).toEqual([sport]);
    }
    expect(saveLoadEntry(entries, { ...tournament, minutes: 81 }, sessions)).toBe(entries);
  });

  it("rejects absent, nonintegral and impossible match lengths without losing adjacent records", () => {
    for (const durations of [[], [0, 80], [-1, 81], [1.5, 78.5], ["80"], [false, 80], [undefined, 60],
      [NaN], new Array(4), Array(1441).fill(1), Array(73).fill(null)]) {
      const bad = { ...tournament, event: { format: "club", durations } };
      expect(validLoadEntries([bad], sessions)).toBe(false);
      expect(readLoadEntries([gym, bad, sport], sessions)).toEqual([gym, sport]);
    }
    const huge = { ...tournament, event: { format: "club", durations: [1430, null] }, minutes: 1450 };
    expect(validLoadEntries([huge], sessions)).toBe(false);
  });
});

describe("storage compatibility", () => {
  afterEach(() => {
    vi.doUnmock("idb");
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  function local(initial: unknown) {
    const map = new Map([["dnevnik-v1", JSON.stringify(initial)]]);
    vi.stubGlobal("localStorage", { getItem: (key: string) => map.get(key), setItem: (key: string, value: string) => map.set(key, value) });
    return map;
  }

  it("reads a v1 localStorage diary and persists load when IDB is unavailable", async () => {
    const map = local({ program, sessions });
    vi.doMock("idb", () => ({ openDB: async () => { throw new Error("IDB unavailable"); } }));
    const db = await import("./db");
    const data = await db.loadOrCreate();
    expect(data).toEqual({ program, sessions, loadEntries: [] });
    const next = { ...data, loadEntries: entries };
    await db.saveAll(next);
    expect(JSON.parse(map.get("dnevnik-v1")!)).toMatchObject(next);
    expect(await db.loadOrCreate()).toEqual(next);
  });

  it("does not replace existing history after a temporary IDB read failure", async () => {
    local(null);
    vi.doMock("idb", () => ({ openDB: async () => { throw new Error("Cannot open"); } }));
    const db = await import("./db");
    const blank = await db.loadOrCreate();
    expect(db.usingIsolatedFallback()).toBe(true);
    await db.saveAll(blank);
    vi.resetModules();
    const history = { program, sessions, loadEntries: entries };
    const store = { get: (key: keyof typeof history) => history[key] };
    vi.doMock("idb", () => ({ openDB: async () => ({ transaction: () => ({ store, done: Promise.resolve() }) }) }));
    expect(await (await import("./db")).loadOrCreate()).toEqual(history);
  });

  it("uses one transaction and recovers the full fallback after an aborted IDB write", async () => {
    local(null);
    const previous = new Map<string, unknown>(Object.entries({ program, sessions }));
    const transaction = vi.fn((_name: string, mode?: string) => ({
      store: { get: (key: string) => previous.get(key), put: vi.fn() },
      done: mode === "readwrite" ? Promise.reject(new Error("Aborted")) : Promise.resolve(),
    }));
    vi.doMock("idb", () => ({ openDB: async () => ({ transaction }) }));
    const db = await import("./db");
    const data = await db.loadOrCreate();
    expect(data).toEqual({ program, sessions, loadEntries: [] });
    const next = { program: { ...program, nextIndex: 1 }, sessions: [done], loadEntries: entries };
    await db.saveAll(next);
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(transaction).toHaveBeenLastCalledWith("kv", "readwrite");
    expect(transaction.mock.results[1].value.store.put.mock.calls.map((call: unknown[]) => call[1]))
      .toEqual(["program", "sessions", "loadEntries", "savedAt"]);
    vi.resetModules();
    expect(await (await import("./db")).loadOrCreate()).toEqual(next);
  });

  it("aborts previously queued writes if a later put throws synchronously", async () => {
    const map = local(null);
    const abort = vi.fn();
    const store = { put: (_value: unknown, key: string) => {
      if (key === "loadEntries") throw new Error("Cannot store activity");
    } };
    vi.doMock("idb", () => ({ openDB: async () => ({ transaction: () => ({ store, abort, done: Promise.resolve() }) }) }));
    const data = { program, sessions, loadEntries: entries };
    await (await import("./db")).saveAll(data);
    expect(abort).toHaveBeenCalledOnce();
    expect(JSON.parse(map.get("dnevnik-v1")!)).toMatchObject(data);
  });
});
