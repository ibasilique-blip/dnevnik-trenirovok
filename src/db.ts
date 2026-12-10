import { openDB, type IDBPDatabase } from "idb";
import type { Program, Session } from "./types";
import { createSeedProgram } from "./seed";

export interface Persisted {
  program: Program;
  sessions: Session[];
}

const LS_KEY = "dnevnik-v1";
let dbPromise: Promise<IDBPDatabase> | null = null;
let useLocal = false;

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

function readLocal(): Persisted | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Persisted;
    if (!data?.program?.workouts) return null;
    return data;
  } catch {
    return null;
  }
}

export async function loadOrCreate(): Promise<Persisted> {
  try {
    const db = await open();
    const program = (await db.get("kv", "program")) as Program | undefined;
    const sessions = (await db.get("kv", "sessions")) as Session[] | undefined;
    if (program?.workouts) return { program, sessions: sessions ?? [] };
  } catch {
    useLocal = true;
    const local = readLocal();
    if (local) return local;
  }
  const created = { program: createSeedProgram(), sessions: [] as Session[] };
  await saveAll(created);
  return created;
}

export async function saveAll(data: Persisted): Promise<void> {
  if (!useLocal) {
    try {
      const db = await open();
      await db.put("kv", data.program, "program");
      await db.put("kv", data.sessions, "sessions");
      return;
    } catch {
      useLocal = true;
    }
  }
  localStorage.setItem(LS_KEY, JSON.stringify(data));
}
