import { openDB, type IDBPDatabase } from "idb";
import type { LoadEntry, Program, Session } from "./types";
import { createSeedProgram } from "./seed";
import { readLoadEntries } from "./load-data";

export interface Persisted {
  program: Program;
  sessions: Session[];
  loadEntries: LoadEntry[];
}

const LS_KEY = "dnevnik-v1";
let dbPromise: Promise<IDBPDatabase> | null = null;
let useLocal = false;
let lastSave = 0;
let readFailed = false;

// In this mode the fallback may be unrelated to a diary in temporarily
// inaccessible IndexedDB. Prompt for an export before either can be replaced.
export const usingIsolatedFallback = () => readFailed;

function open() {
  if (!dbPromise) {
    dbPromise = openDB("dnevnik", 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains("kv")) database.createObjectStore("kv");
      },
    });
  }
  return dbPromise;
}

type Snapshot = Partial<Persisted> & { savedAt?: number };

function readLocal(): Snapshot | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Snapshot;
    if (!data?.program?.workouts) return null;
    return data;
  } catch {
    return null;
  }
}

export async function loadOrCreate(): Promise<Persisted> {
  let source = readLocal();
  try {
    const db = await open();
    const tx = db.transaction("kv");
    const [program, sessions, loadEntries, savedAt] = await Promise.all([
      tx.store.get("program"), tx.store.get("sessions"), tx.store.get("loadEntries"),
      tx.store.get("savedAt"), tx.done,
    ]);
    // After a failed IDB write the fallback may be newer than the last committed snapshot.
    if (program?.workouts && (savedAt ?? 0) >= (source?.savedAt ?? 0)) {
      source = { program, sessions, loadEntries, savedAt };
    }
  } catch {
    useLocal = true;
    readFailed = true;
  }
  if (source?.program) {
    lastSave = source.savedAt ?? 0;
    const sessions = source.sessions ?? [];
    return {
      program: source.program,
      sessions,
      loadEntries: readLoadEntries(source.loadEntries, sessions),
    };
  }
  return { program: createSeedProgram(), sessions: [], loadEntries: [] };
}

export async function saveAll(data: Persisted): Promise<void> {
  if (!useLocal) {
    const stamp = Math.max(lastSave + 1, Date.now());
    lastSave = stamp;
    try {
      const db = await open();
      const tx = db.transaction("kv", "readwrite");
      const snapshot = { program: data.program, sessions: data.sessions, loadEntries: data.loadEntries, savedAt: stamp };
      try {
        await Promise.all([tx.done, ...Object.entries(snapshot).map(async ([key, value]) => tx.store.put(value, key))]);
      } catch (error) {
        // A synchronous put failure does not abort earlier requests automatically.
        try { tx.abort(); } catch { /* already aborted */ }
        throw error;
      }
      return;
    } catch {
      if (stamp !== lastSave) return; // A newer full snapshot is already queued.
      useLocal = true;
    }
  }
  // Only failed writes to a known IDB generate a newer stamp. Opening with
  // IDB blocked must not make a stale fallback outrank the real diary.
  localStorage.setItem(LS_KEY, JSON.stringify({ ...data, savedAt: lastSave }));
}
