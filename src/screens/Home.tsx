import { useEffect, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { deloadDue, estimateMinutes } from "../logic";

export function HomeScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const next = program.workouts[program.nextIndex] ?? program.workouts[0];
  const done = diary.sessions.filter((s) => s.status === "done");
  const due = deloadDue(program);
  const [toast, setToast] = useState(nav.route.name === "home" && nav.route.toast === true);
  const [deloadOpen, setDeloadOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), 1600);
    return () => window.clearTimeout(id);
  }, [toast]);

  function start(workoutId: string) {
    if (diary.active) nav.push({ name: "session" });
    else {
      diary.startWorkout(workoutId);
      nav.push({ name: "session" });
    }
  }

  return (
    <div>
      <h1 className="display">{next.name}</h1>
      <p className="meta">
        {next.slots.length} упр. · {estimateMinutes(next.slots, program.restSeconds)} мин
      </p>
      {!program.hintDismissed && (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            diary.patchProgram((p) => ({ ...p, hintDismissed: true }));
            nav.go({ name: "settings" });
          }}
        >
          Копия в «Ещё»
        </button>
      )}
      {diary.active && (
        <button type="button" className="text-btn" onClick={() => diary.discardActive()}>
          Сбросить
        </button>
      )}
      {program.deload && (
        <p className="meta">
          Разгрузка · {program.deload.sessionsLeft}
          <button type="button" className="text-btn" onClick={() => diary.patchProgram((p) => ({ ...p, deload: null, lastDeloadAt: Date.now() }))}>
            Закончить
          </button>
        </p>
      )}
      {due && (
        <div className="fold">
          <button type="button" className="text-btn" onClick={() => setDeloadOpen((v) => !v)}>
            Разгрузка
          </button>
          {deloadOpen && (
            <div className="row">
              <button
                type="button"
                className="btn-tiny"
                onClick={() => diary.patchProgram((p) => ({ ...p, deload: { sessionsLeft: 4, setFactor: 0.6, weightFactor: 1 } }))}
              >
                −40%
              </button>
              <button
                type="button"
                className="btn-tiny"
                onClick={() => diary.patchProgram((p) => ({ ...p, deload: { sessionsLeft: 4, setFactor: 0.6, weightFactor: 0.9 } }))}
              >
                −40% и вес
              </button>
              <button
                type="button"
                className="btn-tiny"
                onClick={() => diary.patchProgram((p) => ({ ...p, deloadSnoozeUntil: Date.now() + 7 * 86400000 }))}
              >
                Позже
              </button>
            </div>
          )}
        </div>
      )}
      <details className="fold">
        <summary>Тренировки</summary>
        <div className="body">
          {program.workouts.map((workout) => (
            <button key={workout.id} type="button" className="row-btn" onClick={() => nav.push({ name: "workout", workoutId: workout.id })}>
              <span>
                <strong>
                  {workout.name}
                  {workout.id === next.id ? " · эта" : ""}
                </strong>
                <small>{workout.slots.length} упр.</small>
              </span>
            </button>
          ))}
        </div>
      </details>
      <button type="button" className="row-btn" onClick={() => nav.push({ name: "history" })}>
        <span>
          <strong>История</strong>
          <small>{done.length === 0 ? "пусто" : `${done.length}`}</small>
        </span>
      </button>
      <div className="dock over-tabs">
        <button type="button" className="btn-primary" onClick={() => start(next.id)}>
          {diary.active ? "Продолжить" : "Начать"}
        </button>
      </div>
      {toast && <div className="toast">Сохранено</div>}
    </div>
  );
}
