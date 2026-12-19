import type { BackupFile, LoadEntry, Session, SquashEvent } from "./types";

// Midpoint of the user's usual 10–30 min range. Never clamp an actual match to that range.
export const DEFAULT_MATCH_MINUTES = 20;

export function matchStats(event: SquashEvent) {
  let minutes = 0, estimated = 0;
  for (const duration of event.durations) {
    if (duration === null) estimated++;
    minutes += duration ?? DEFAULT_MATCH_MINUTES;
  }
  return { count: event.durations.length, minutes, estimated };
}

function isEvent(value: unknown): value is SquashEvent {
  if (!value || typeof value !== "object") return false;
  const { format, durations } = value as Partial<SquashEvent>;
  if ((format !== "tournament" && format !== "club") ||
      !Array.isArray(durations) || durations.length < 1 || durations.length > 1440) return false;
  for (const n of durations) {
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 1440)) return false;
  }
  return true;
}

export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const midnight = new Date(value + "T00:00:00Z");
  return Number.isFinite(midnight.getTime()) && midnight.toISOString().slice(0, 10) === value;
}

function isEntry(value: unknown): value is LoadEntry {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LoadEntry>;
  if (typeof item.id !== "string" || !item.id.trim() ||
      typeof item.minutes !== "number" || !Number.isInteger(item.minutes) || item.minutes < 1 || item.minutes > 1440 ||
      typeof item.rpe !== "number" || !Number.isInteger(item.rpe) || item.rpe < 1 || item.rpe > 10) return false;
  if ("event" in item && item.event !== undefined &&
      (item.kind !== "squash" || !isEvent(item.event) || matchStats(item.event).minutes !== item.minutes)) return false;
  if (item.kind === "gym") return true;
  return (item.kind === "squash" || item.kind === "step" || item.kind === "flexibility") &&
    isDayKey(item.date) && (item.note === undefined || typeof item.note === "string");
}

// Reject ambiguous references as well as missing and active sessions.
type SessionRef = Pick<Session, "id" | "status">;
function completedIds(sessions: SessionRef[]) {
  const seen = new Set<string>();
  const done = new Set<string>();
  for (const { id, status } of sessions) {
    if (!seen.has(id) && status === "done") done.add(id);
    else done.delete(id);
    seen.add(id);
  }
  return done;
}

// In local storage one stale reference must not erase all unrelated activities.
export function readLoadEntries(value: unknown, sessions: SessionRef[]): LoadEntry[] {
  if (!Array.isArray(value)) return [];
  const gym = completedIds(sessions);
  const sports = new Set<string>();
  return value.filter((item): item is LoadEntry => {
    if (!isEntry(item)) return false;
    if (item.kind === "gym") return gym.delete(item.id);
    if (sports.has(item.id)) return false;
    sports.add(item.id);
    return true;
  });
}

// Imports are all-or-nothing. Never apply a partial backup.
export function validLoadEntries(value: unknown, sessions: SessionRef[]): value is LoadEntry[] {
  return Array.isArray(value) && readLoadEntries(value, sessions).length === value.length;
}

// Sports share an ID namespace so editing the activity type never creates a second row.
function matches(item: LoadEntry, kind: LoadEntry["kind"], id: string) {
  return item.id === id && (item.kind === "gym") === (kind === "gym");
}

export function saveLoadEntry(list: LoadEntry[], entry: LoadEntry, sessions: SessionRef[]): LoadEntry[] {
  if (!validLoadEntries([entry], sessions)) return list;
  const index = list.findIndex(item => matches(item, entry.kind, entry.id));
  return index === -1 ? [...list, entry] : list.map((item, i) => i === index ? entry : item);
}

export function removeLoadEntry(list: LoadEntry[], kind: LoadEntry["kind"], id: string) {
  return list.filter(item => !matches(item, kind, id));
}

export function restoredLoad(backup: BackupFile, current: LoadEntry[]) {
  if (backup.loadEntries !== undefined) return backup.loadEntries;
  // A legacy backup has no opinion on external activities. Only retain linked ratings.
  const done = completedIds(backup.sessions);
  return current.filter(item => item.kind !== "gym" || done.has(item.id));
}
