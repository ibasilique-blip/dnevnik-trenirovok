import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BackupFile, ExerciseSlot, LoadEntry, Program, Session } from "./types";
import { loadOrCreate, saveAll, usingIsolatedFallback } from "./db";
import { removeLoadEntry, restoredLoad, saveLoadEntry } from "./load-data";
import { buildDemoSessions } from "./demo";
import {
  blankSlot,
  createSession,
  finishSessionWithHistory,
  moveSlot,
  nextGroupNumber,
  recomputeEditedSession,
  restoreSlotFromHistory,
  type WeightOverride,
} from "./logic";
import { resetPrescription } from "./seed";

interface Diary {
  ready: boolean;
  program: Program | null;
  sessions: Session[];
  loadEntries: LoadEntry[];
  saveLoad: (entry: LoadEntry) => void;
  deleteLoad: (kind: LoadEntry["kind"], id: string) => void;
  active: Session | null;
  startWorkout: (workoutId: string) => void;
  discardActive: () => void;
  patchActive: (recipe: (session: Session) => Session) => void;
  finishActive: (note: string, overrides: WeightOverride[]) => void;
  deleteSession: (id: string) => void;
  saveEdited: (session: Session) => void;
  patchProgram: (recipe: (program: Program) => Program) => void;
  patchSlot: (workoutId: string, slotId: string, patch: Partial<ExerciseSlot>, touchPlan?: boolean) => void;
  addBlank: (workoutId: string) => string | null;
  removeSlot: (workoutId: string, slotId: string) => void;
  reorder: (workoutId: string, index: number, dir: -1 | 1) => void;
  importBackup: (data: BackupFile) => void;
  resetPlan: () => void;
  loadDemo: () => void;
}

const Ctx = createContext<Diary | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [program, setProgram] = useState<Program | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loadEntries, setLoadEntries] = useState<LoadEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let cancel = false;
    loadOrCreate().then((data) => {
      if (cancel) return;
      setProgram(data.program);
      setSessions(data.sessions);
      setLoadEntries(data.loadEntries);
      setReady(true);
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !program) return;
    let current = true;
    void saveAll({ program, sessions, loadEntries }).then(
      () => { if (current) setSaveFailed(false); },
      () => { if (current) setSaveFailed(true); },
    );
    return () => { current = false; };
  }, [program, sessions, loadEntries, ready]);

  const api = useMemo<Diary>(() => {
    const active = sessions.find((s) => s.status === "active") ?? null;
    return {
      ready,
      program,
      sessions,
      active,
      loadEntries,
      saveLoad(entry) {
        setLoadEntries(list => saveLoadEntry(list, entry, sessions));
      },
      deleteLoad(kind, id) {
        setLoadEntries(list => removeLoadEntry(list, kind, id));
      },
      startWorkout(workoutId) {
        if (!program || active) return;
        const session = createSession(program, workoutId, crypto.randomUUID());
        setSessions((list) => [...list, session]);
      },
      discardActive() {
        if (!active) return;
        setSessions((list) => list.filter((s) => s.id !== active.id));
      },
      patchActive(recipe) {
        if (!active) return;
        setSessions((list) => list.map((s) => (s.id === active.id ? recipe(s) : s)));
      },
      finishActive(note, overrides) {
        if (!program || !active) return;
        const history = sessions.filter((s) => s.status === "done");
        const result = finishSessionWithHistory({ ...active, note }, program, history, overrides);
        setProgram(result.program);
        setSessions((list) => list.map((s) => (s.id === active.id ? result.session : s)));
      },
      deleteSession(id) {
        if (!program) return;
        const removedSlots = new Set(sessions.find((s) => s.id === id)?.exercises.map((e) => e.slotId) ?? []);
        const next = sessions.filter((s) => s.id !== id);
        setSessions(next);
        setLoadEntries(list => removeLoadEntry(list, "gym", id));
        setProgram({
          ...program,
          workouts: program.workouts.map((w) => ({
            ...w,
            slots: w.slots.map((slot) => removedSlots.has(slot.id) ? restoreSlotFromHistory(slot, next) : slot),
          })),
        });
      },
      saveEdited(session) {
        if (!program) return;
        const result = recomputeEditedSession(session, sessions, program);
        setProgram(result.program);
        setSessions((list) => list.map((s) => (s.id === session.id ? result.session : s)));
      },
      patchProgram(recipe) {
        if (!program) return;
        setProgram(recipe(program));
      },
      patchSlot(workoutId, slotId, patch, touchPlan = false) {
        if (!program) return;
        setProgram({
          ...program,
          workouts: program.workouts.map((w) =>
            w.id !== workoutId
              ? w
              : {
                  ...w,
                  slots: w.slots.map((s) =>
                    s.id !== slotId ? s : { ...s, ...patch, planEditedAt: touchPlan ? Date.now() : s.planEditedAt },
                  ),
                },
          ),
        });
      },
      addBlank(workoutId) {
        if (!program) return null;
        const id = crypto.randomUUID();
        setProgram({
          ...program,
          workouts: program.workouts.map((w) =>
            w.id !== workoutId ? w : { ...w, slots: [...w.slots, blankSlot(id, nextGroupNumber(w.slots))] },
          ),
        });
        return id;
      },
      removeSlot(workoutId, slotId) {
        if (!program) return;
        setProgram({
          ...program,
          workouts: program.workouts.map((w) =>
            w.id !== workoutId ? w : { ...w, slots: w.slots.filter((s) => s.id !== slotId) },
          ),
        });
      },
      reorder(workoutId, index, dir) {
        if (!program) return;
        setProgram({
          ...program,
          workouts: program.workouts.map((w) => (w.id !== workoutId ? w : { ...w, slots: moveSlot(w.slots, index, dir) })),
        });
      },
      importBackup(data) {
        setProgram(data.program);
        setSessions(data.sessions);
        setLoadEntries(list => restoredLoad(data, list));
      },
      resetPlan() {
        if (!program) return;
        setProgram(resetPrescription(program));
      },
      loadDemo() {
        if (!program) return;
        const demo = buildDemoSessions(program);
        setSessions((list) => [...list.filter((s) => s.status === "active" || !s.id.startsWith("demo-")), ...demo]);
        setLoadEntries(list => list.filter(item => item.kind !== "gym" || !item.id.startsWith("demo-")));
      },
    };
  }, [program, sessions, loadEntries, ready]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__diary = { loadDemo: api.loadDemo };
  }, [api]);

  return <Ctx.Provider value={api}>
    {ready && !saveFailed && usingIsolatedFallback() && <p className="storage-notice" role="status">
      Основное хранилище недоступно. Записи сохраняются отдельно. Перед закрытием скачайте копию в настройках.
    </p>}
    {saveFailed && <p role="alert" className="storage-notice danger">
      Не удалось сохранить изменения на устройстве. До закрытия дневника скачайте копию в настройках.
    </p>}
    {children}
  </Ctx.Provider>;
}

export function useDiary(): Diary {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("Дневник не подключён");
  return ctx;
}
