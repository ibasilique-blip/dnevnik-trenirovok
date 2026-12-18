import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { LoggedSet, Session } from "../types";
import { manualEntry, formatLogSummary } from "../logic";
import { DecimalInput, RirPicker, TopBar, formatWhen } from "../parts";

export function HistoryScreen() {
  const diary = useDiary();
  const nav = useNav();
  const done = diary.sessions.filter((s) => s.status === "done").sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  return (
    <div>
      <TopBar title="История" onBack={() => nav.pop()} />
      {done.length === 0 && <p className="empty">Записей ещё нет.</p>}
      {done.map((session) => (
        <button key={session.id} type="button" className="row-btn" onClick={() => nav.push({ name: "sessionDetail", sessionId: session.id })}>
          <span>
            <strong>{session.workoutName}</strong>
            <small>
              {formatWhen(session.finishedAt ?? session.startedAt)}
              {session.deloadApplied ? " · разгрузка" : ""}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}

export function SessionDetailScreen({ sessionId }: { sessionId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const original = diary.sessions.find((s) => s.id === sessionId);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<Session | null>(null);
  const [armed, setArmed] = useState(false);
  if (!original) return <p className="empty">Запись не найдена.</p>;
  const session = draft ?? original;
  const minutes = session.finishedAt ? Math.max(1, Math.round((session.finishedAt - session.startedAt) / 60000)) : 0;

  function patchSet(slotId: string, index: number, recipe: (set: LoggedSet) => LoggedSet) {
    const base = draft ?? original!;
    setDraft({
      ...base,
      exercises: base.exercises.map((log) =>
        log.slotId !== slotId ? log : { ...log, sets: log.sets.map((set, i) => (i === index ? recipe(set) : set)) },
      ),
    });
    setEdit(true);
  }

  return (
    <div>
      <TopBar title={session.workoutName} onBack={() => nav.pop()} />
      <p className="meta">
        {formatWhen(session.finishedAt ?? session.startedAt)} · {minutes} мин
        {session.deloadApplied ? " · разгрузка" : ""}
      </p>
      {session.note && <p>{session.note}</p>}
      {session.exercises.map((log) => (
        <article key={log.slotId} className="card">
          <h2>{log.name}</h2>
          {!edit && <p className="hint">{formatLogSummary(log) || "Подходы не записаны"}</p>}
          {log.reason && !edit && <p className="hint">{log.reason}</p>}
          {edit &&
            log.sets.map((set, index) => (
              <div key={index} style={{ marginTop: 10 }}>
                <p className="hint">Подход {index + 1}</p>
                {log.loadMode !== "time" && <DecimalInput label="Вес" value={set.weight} onValue={(n) => patchSet(log.slotId, index, (item) => ({ ...item, weight: n }))} />}
                {log.unilateral ? (
                  <div className="pair" style={{ marginTop: 8 }}>
                    <DecimalInput label="Левая" value={set.left.reps} onValue={(n) => patchSet(log.slotId, index, (item) => ({ ...item, left: { ...item.left, reps: n } }))} />
                    <DecimalInput label="Правая" value={set.right.reps} onValue={(n) => patchSet(log.slotId, index, (item) => ({ ...item, right: { ...item.right, reps: n } }))} />
                  </div>
                ) : (
                  <div style={{ marginTop: 8 }}>
                    <DecimalInput label={log.loadMode === "time" ? "Секунды" : "Повторы"} value={set.reps} onValue={(n) => patchSet(log.slotId, index, (item) => ({ ...item, reps: n }))} />
                  </div>
                )}
                {!manualEntry(log.contentKey) && !log.unilateral && <RirPicker value={set.rir} onChange={(n) => patchSet(log.slotId, index, (item) => ({ ...item, rir: n }))} />}
              </div>
            ))}
        </article>
      ))}
      <div className="row" style={{ display: "flex", gap: 8 }}>
        {!edit ? (
          <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setEdit(true)}>
            Изменить подходы
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary"
            style={{ flex: 1 }}
            onClick={() => {
              if (draft) diary.saveEdited(draft);
              setEdit(false);
              setDraft(null);
            }}
          >
            Сохранить правки
          </button>
        )}
      </div>
      {!armed ? (
        <button type="button" className="btn-danger" style={{ marginTop: 12 }} onClick={() => setArmed(true)}>
          Удалить тренировку
        </button>
      ) : (
        <div className="banner">
          <strong>Удалить эту запись?</strong>
          <div className="row">
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                diary.deleteSession(session.id);
                nav.pop();
              }}
            >
              Удалить
            </button>
            <button type="button" className="btn-tiny" onClick={() => setArmed(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
