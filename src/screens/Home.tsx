import { useEffect, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { deloadDue, estimateMinutes, weeksSince } from "../logic";
import { formatWhen } from "../parts";

export function HomeScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const next = program.workouts[program.nextIndex] ?? program.workouts[0];
  const done = diary.sessions.filter((s) => s.status === "done").sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  const due = deloadDue(program);
  const anchor = program.lastDeloadAt ?? program.startedAt;
  const weeks = Math.floor(weeksSince(anchor));
  const [toast, setToast] = useState(nav.route.name === "home" && nav.route.toast === true);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  return (
    <div>
      <p className="coach-chip">{program.coachLabel}</p>
      <h1 className="display">{next.name}</h1>
      <p className="meta">
        Следующая по кругу · {next.slots.length} упражнений · около {estimateMinutes(next.slots, program.restSeconds)} мин
      </p>
      {!program.hintDismissed && (
        <div className="banner">
          <strong>Данные только на этом телефоне</strong>
          <p className="hint">Резервная копия — в разделе «Ещё». Без неё удаление сайта сотрёт историю.</p>
          <button type="button" className="btn-tiny" onClick={() => diary.patchProgram((p) => ({ ...p, hintDismissed: true }))}>
            Понятно
          </button>
        </div>
      )}
      {diary.active && (
        <div className="banner accent">
          <strong>Тренировка не закончена</strong>
          <p className="hint">{diary.active.workoutName} · можно продолжить с того же подхода.</p>
          <div className="row">
            <button type="button" className="btn-tiny" onClick={() => nav.push({ name: "session" })}>
              Продолжить
            </button>
            <button type="button" className="btn-tiny" onClick={() => diary.discardActive()}>
              Удалить черновик
            </button>
          </div>
        </div>
      )}
      {program.deload && (
        <div className="banner">
          <strong>Разгрузка</strong>
          <p className="hint">
            Осталось {program.deload.sessionsLeft} тренировок. Подходов меньше
            {program.deload.weightFactor < 1 ? ", вес тоже чуть ниже" : ""}. Прогрессия на этих тренировках не двигает план.
          </p>
          <button type="button" className="btn-tiny" onClick={() => diary.patchProgram((p) => ({ ...p, deload: null, lastDeloadAt: Date.now() }))}>
            Закончить разгрузку
          </button>
        </div>
      )}
      {due && (
        <div className="banner">
          <strong>Пора разгрузочная</strong>
          <p className="hint">Прошло около {Math.max(weeks, 6)} недель. Следующие 4 тренировки: −40% подходов.</p>
          <div className="row">
            <button
              type="button"
              className="btn-tiny"
              onClick={() => diary.patchProgram((p) => ({ ...p, deload: { sessionsLeft: 4, setFactor: 0.6, weightFactor: 1 } }))}
            >
              −40% подходов
            </button>
            <button
              type="button"
              className="btn-tiny"
              onClick={() => diary.patchProgram((p) => ({ ...p, deload: { sessionsLeft: 4, setFactor: 0.6, weightFactor: 0.9 } }))}
            >
              И −10% веса
            </button>
            <button
              type="button"
              className="btn-tiny"
              onClick={() => diary.patchProgram((p) => ({ ...p, deloadSnoozeUntil: Date.now() + 7 * 86400000 }))}
            >
              Через неделю
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        className="btn-primary"
        onClick={() => {
          if (diary.active) nav.push({ name: "session" });
          else {
            diary.startWorkout(next.id);
            nav.push({ name: "session" });
          }
        }}
      >
        {diary.active ? "К текущей тренировке" : "Начать"}
      </button>
      <ul className="next-list">
        {next.slots.slice(0, 4).map((slot) => (
          <li key={slot.id}>
            <span className="badge">{slot.group}{slot.letter}</span>
            <span>{slot.name}</span>
          </li>
        ))}
      </ul>
      <h2 className="section-title">Все тренировки</h2>
      {program.workouts.map((workout) => (
        <div key={workout.id} className="row-btn" style={{ gap: 8 }}>
          <button type="button" onClick={() => nav.push({ name: "workout", workoutId: workout.id })} style={{ flex: 1, textAlign: "left", minHeight: 52 }}>
            <strong>
              {workout.name}
              {workout.id === next.id ? " · следующая" : ""}
            </strong>
            <small>{workout.slots.length} упражнений</small>
          </button>
          <button
            type="button"
            className="btn-tiny"
            onClick={() => {
              if (!diary.active) diary.startWorkout(workout.id);
              nav.push({ name: "session" });
            }}
          >
            Начать
          </button>
        </div>
      ))}
      <h2 className="section-title">История</h2>
      {done.length === 0 && <p className="empty">Пока пусто. Первая тренировка начнётся кнопкой выше.</p>}
      {done.slice(0, 6).map((session) => (
        <button key={session.id} type="button" className="row-btn" onClick={() => nav.push({ name: "sessionDetail", sessionId: session.id })}>
          <span>
            <strong>{session.workoutName}</strong>
            <small>
              {formatWhen(session.finishedAt ?? session.startedAt)}
              {session.note ? ` · ${session.note}` : ""}
            </small>
          </span>
        </button>
      ))}
      {done.length > 0 && (
        <button type="button" className="btn-tiny" onClick={() => nav.push({ name: "history" })}>
          Вся история
        </button>
      )}
      {toast && <div className="toast">Тренировка сохранена</div>}
    </div>
  );
}
