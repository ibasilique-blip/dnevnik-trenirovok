import { useEffect, useMemo, useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { ExerciseLog, LoggedSet, Session } from "../types";
import { decideForLog, findSlot, formatLogSummary, formatNum, formatRepRange, performanceSets, priorsForSlot, slotLabel } from "../logic";
import { beep, holdScreen, releaseScreen, unlockAudio, vibrate } from "../feedback";
import { DecimalInput, RirPicker, Tag, TopBar } from "../parts";

export function SessionScreen() {
  const diary = useDiary();
  const nav = useNav();
  const session = diary.active;
  const program = diary.program;
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const beeped = useRef<number | null>(null);

  useEffect(() => {
    void holdScreen();
    const onVis = () => {
      if (document.visibilityState === "visible") void holdScreen();
    };
    document.addEventListener("visibilitychange", onVis);
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(id);
      releaseScreen();
    };
  }, []);

  useEffect(() => {
    if (!session?.restUntil || !program) return;
    if (now < session.restUntil) return;
    if (beeped.current === session.restUntil) return;
    beeped.current = session.restUntil;
    if (program.sound) beep();
    if (program.vibrate) vibrate();
  }, [now, session?.restUntil, program]);

  if (!session || !program) {
    return (
      <div>
        <TopBar title="Тренировка" onBack={() => nav.pop()} />
        <p className="empty">Нет активной тренировки.</p>
      </div>
    );
  }
  if (session.reviewing) return <Review session={session} />;

  const step = session.queue[session.cursor];
  if (!step) {
    return (
      <div>
        <TopBar title={session.workoutName} onBack={() => nav.pop()} />
        <p className="empty">В тренировке нет подходов.</p>
        <button type="button" className="btn-primary" onClick={() => diary.patchActive((s) => ({ ...s, reviewing: true }))}>
          Завершить
        </button>
      </div>
    );
  }

  const log = session.exercises.find((e) => e.slotId === step.slotId);
  if (!log) return null;
  const set = log.sets[step.setIndex];
  const slot = findSlot(program, log.slotId)?.slot;
  const mates = session.exercises.filter((e) => log.group && e.group === log.group);
  const doneCount = session.cursor;
  const total = Math.max(session.queue.length, 1);
  const resting = session.restUntil != null;
  const left = session.restUntil ? Math.max(0, session.restUntil - now) : 0;
  const nextStep = session.queue[session.cursor];
  const nextLog = nextStep ? session.exercises.find((e) => e.slotId === nextStep.slotId) : undefined;

  function patchSet(recipe: (current: LoggedSet) => LoggedSet) {
    diary.patchActive((s) => ({
      ...s,
      exercises: s.exercises.map((e) =>
        e.slotId !== log!.slotId
          ? e
          : { ...e, sets: e.sets.map((item, index) => (index === step.setIndex ? recipe(item) : item)) },
      ),
    }));
  }

  function valid(): string {
    if (!set) return "Нет подхода";
    if (log!.loadMode === "weight" || log!.loadMode === "assisted") {
      if (set.weight == null) return log!.loadMode === "assisted" ? "Укажите вес помощи." : "Укажите вес.";
    }
    if (log!.unilateral) {
      if (set.left.reps == null || set.right.reps == null) return "Нужны повторы и слева, и справа.";
      if (set.left.rir == null || set.right.rir == null) return "Отметьте запас для обеих сторон.";
    } else {
      if (set.reps == null) return log!.loadMode === "time" ? "Укажите секунды." : "Укажите повторы.";
      if (set.rir == null) return "Отметьте запас, от 0 до 4+.";
    }
    return "";
  }

  function complete() {
    const problem = valid();
    if (problem) {
      setError(problem);
      return;
    }
    unlockAudio();
    const last = session!.cursor >= session!.queue.length - 1;
    diary.patchActive((s) => ({
      ...s,
      cursor: last ? s.cursor : s.cursor + 1,
      reviewing: last,
      restUntil: last ? null : Date.now() + program!.restSeconds * 1000,
    }));
    setError("");
    if (program!.vibrate) vibrate(20);
  }

  const lastSame = [...diary.sessions]
    .filter((s) => s.status === "done")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .map((s) => s.exercises.find((e) => e.slotId === log.slotId))
    .find((e) => e && performanceSets(e).length);

  return (
    <div>
      <TopBar
        title={session.workoutName}
        onBack={() => {
          if (resting || session.cursor > 0) {
            diary.patchActive((s) => ({ ...s, restUntil: null, cursor: Math.max(0, s.cursor - (resting ? 1 : 1)) }));
            if (!resting && session.cursor === 0) nav.pop();
            if (resting || session.cursor > 0) return;
          }
          nav.pop();
        }}
      />
      <div className="progress-line" aria-hidden="true">
        <span style={{ width: `${(doneCount / total) * 100}%` }} />
      </div>
      <p className="session-kicker">
        {log.group ? `Суперсет ${log.group}` : "Подход"} · {step.setIndex + 1} из {log.sets.length}
        {session.deloadApplied ? " · разгрузка" : ""}
      </p>
      {mates.length > 1 && (
        <div className="mates">
          {mates.map((mate) => (
            <button key={mate.slotId} type="button" className={mate.slotId === log.slotId ? "on" : ""} disabled>
              {slotLabel(mate)} {mate.name.split("(")[0]}
            </button>
          ))}
        </div>
      )}
      <h1 className="display" style={{ fontSize: 26 }}>
        {log.name}
      </h1>
      <p className="meta">
        План {log.loadMode === "assisted" ? "помощь " : ""}
        {formatNum(log.plannedWeight)} · {formatRepRange(log)}
        {log.unilateral ? " · сначала левая" : ""}
      </p>
      {lastSame && <p className="hint">Прошлый раз: {formatLogSummary(lastSame)}</p>}
      <button type="button" className="btn-tiny" onClick={() => nav.push({ name: "detail", workoutId: session.workoutId, slotId: log.slotId })}>
        Техника и мышцы
      </button>

      {(log.loadMode === "weight" || log.loadMode === "assisted" || (log.loadMode === "bodyweight" && log.plannedWeight)) && (
        <>
          <label className="lbl">{log.loadMode === "assisted" ? "Помощь, кг" : "Вес, кг"}</label>
          <div className="weight-row">
            <button type="button" className="round" aria-label="Меньше" onClick={() => patchSet((item) => ({ ...item, weight: Math.max(0, (item.weight ?? 0) - (log.increment || 1)) }))}>
              −
            </button>
            <DecimalInput label="Вес" big value={set.weight} onValue={(n) => patchSet((item) => ({ ...item, weight: n }))} />
            <button type="button" className="round" aria-label="Больше" onClick={() => patchSet((item) => ({ ...item, weight: (item.weight ?? 0) + (log.increment || 1) }))}>
              +
            </button>
          </div>
        </>
      )}

      {log.unilateral ? (
        <>
          <SideFields title="Левая" reps={set.left.reps} rir={set.left.rir} time={log.loadMode === "time"} onReps={(n) => patchSet((item) => ({ ...item, left: { ...item.left, reps: n } }))} onRir={(n) => patchSet((item) => ({ ...item, left: { ...item.left, rir: n } }))} />
          <SideFields title="Правая" reps={set.right.reps} rir={set.right.rir} time={log.loadMode === "time"} onReps={(n) => patchSet((item) => ({ ...item, right: { ...item.right, reps: n } }))} onRir={(n) => patchSet((item) => ({ ...item, right: { ...item.right, rir: n } }))} />
          {set.left.reps != null && set.right.reps != null && set.left.reps !== set.right.reps && (
            <p className="asym">
              {set.right.reps > set.left.reps
                ? `Левая меньше на ${set.right.reps - set.left.reps}`
                : `Правая меньше на ${set.left.reps - set.right.reps}`}
            </p>
          )}
        </>
      ) : (
        <>
          <label className="lbl">{log.loadMode === "time" ? "Секунды" : "Повторы"}</label>
          <div className="weight-row">
            <button type="button" className="round" aria-label="Меньше" onClick={() => patchSet((item) => ({ ...item, reps: Math.max(0, (item.reps ?? 0) - 1) }))}>
              −
            </button>
            <DecimalInput label={log.loadMode === "time" ? "Секунды" : "Повторы"} big value={set.reps} onValue={(n) => patchSet((item) => ({ ...item, reps: n }))} />
            <button type="button" className="round" aria-label="Больше" onClick={() => patchSet((item) => ({ ...item, reps: (item.reps ?? 0) + 1 }))}>
              +
            </button>
          </div>
          <label className="lbl">Запас, RIR</label>
          <RirPicker value={set.rir} onChange={(n) => patchSet((item) => ({ ...item, rir: n }))} />
        </>
      )}

      <label className="lbl" htmlFor="ex-note">
        Заметка к упражнению
      </label>
      <textarea id="ex-note" className="area" value={log.note} onChange={(e) => diary.patchActive((s) => ({ ...s, exercises: s.exercises.map((item) => (item.slotId === log.slotId ? { ...item, note: e.target.value } : item)) }))} />
      {slot?.needsVideo && (
        <label className="check">
          <input
            type="checkbox"
            checked={log.videoDone}
            onChange={() => {
              diary.patchActive((s) => ({
                ...s,
                exercises: s.exercises.map((item) => (item.slotId === log.slotId ? { ...item, videoDone: !item.videoDone } : item)),
              }));
              diary.patchSlot(session.workoutId, log.slotId, { videoDone: !log.videoDone });
            }}
          />
          Видео для тренера снято
        </label>
      )}
      <p className="error">{error}</p>
      <button type="button" className="btn-ghost" style={{ width: "100%" }} onClick={() => diary.patchActive((s) => ({ ...s, reviewing: true, restUntil: null }))}>
        Завершить тренировку
      </button>
      <div className="dock">
        <button type="button" className="btn-primary" onClick={complete}>
          Подход готов
        </button>
      </div>
      {resting && (
        <div className="rest-host">
          <div className="rest" role="dialog" aria-label="Отдых">
            <p className="session-kicker">Отдых</p>
            <div className="clock">{formatClock(left)}</div>
            <p className="hint" style={{ textAlign: "center" }}>
              Дальше: {nextLog ? `${slotLabel(nextLog)} ${nextLog.name}` : "итог"}
            </p>
            <div className="rest-actions">
              <button type="button" className="btn-ghost" onClick={() => diary.patchActive((s) => ({ ...s, restUntil: (s.restUntil ?? Date.now()) + 30000 }))}>
                +30 с
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => diary.patchActive((s) => ({ ...s, restUntil: Math.max(Date.now(), (s.restUntil ?? Date.now()) - 15000) }))}
              >
                −15 с
              </button>
              <button type="button" className="btn-primary" style={{ minHeight: 44 }} onClick={() => diary.patchActive((s) => ({ ...s, restUntil: null }))}>
                Дальше
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SideFields({
  title,
  reps,
  rir,
  time,
  onReps,
  onRir,
}: {
  title: string;
  reps: number | null;
  rir: number | null;
  time: boolean;
  onReps: (n: number | null) => void;
  onRir: (n: number) => void;
}) {
  return (
    <div>
      <label className="lbl">{title}</label>
      <DecimalInput label={`${title}: ${time ? "секунды" : "повторы"}`} big value={reps} onValue={onReps} />
      <div style={{ height: 8 }} />
      <RirPicker value={rir} onChange={onRir} />
    </div>
  );
}

function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function Review({ session }: { session: Session }) {
  const diary = useDiary();
  const nav = useNav();
  const history = diary.sessions.filter((s) => s.status === "done" && s.id !== session.id);
  const decisions = useMemo(
    () => session.exercises.map((log) => decideForLog(log, priorsForSlot(history, log.slotId, Date.now()))),
    [session.exercises, history],
  );
  const [weights, setWeights] = useState<Record<string, number | null>>(() => {
    const init: Record<string, number | null> = {};
    session.exercises.forEach((log, i) => {
      init[log.slotId] = decisions[i]?.nextWeight ?? log.plannedWeight;
    });
    return init;
  });
  const [note, setNote] = useState(session.note);

  return (
    <div>
      <TopBar title="Итог" onBack={() => diary.patchActive((s) => ({ ...s, reviewing: false }))} />
      <h1 className="display" style={{ fontSize: 28 }}>
        {session.workoutName}
      </h1>
      {session.deloadApplied && <p className="hint">Разгрузка: план в программе не меняется.</p>}
      {session.exercises.map((log, index) => (
        <ReviewRow
          key={log.slotId}
          log={log}
          decision={decisions[index]}
          weight={weights[log.slotId] ?? null}
          locked={session.deloadApplied}
          onWeight={(n) => setWeights((cur) => ({ ...cur, [log.slotId]: n }))}
        />
      ))}
      <label className="lbl" htmlFor="session-note">
        Заметка к тренировке
      </label>
      <textarea id="session-note" className="area" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dock">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            diary.finishActive(
              note,
              session.exercises.map((log) => ({ slotId: log.slotId, weight: weights[log.slotId] ?? null })),
            );
            nav.go({ name: "home", toast: true });
          }}
        >
          Сохранить
        </button>
      </div>
    </div>
  );
}

function ReviewRow({
  log,
  decision,
  weight,
  locked,
  onWeight,
}: {
  log: ExerciseLog;
  decision: ReturnType<typeof decideForLog>;
  weight: number | null;
  locked: boolean;
  onWeight: (n: number | null) => void;
}) {
  const worked = performanceSets(log).length > 0;
  return (
    <article className="card">
      <h2>{log.name}</h2>
      {worked ? <Tag tag={decision.tag} /> : <p className="hint">Подходы не записаны</p>}
      {worked && <p className="hint">{decision.reason}</p>}
      {decision.suggestReduce && <p className="asym">Рекомендация уже учтена в следующем весе.</p>}
      {!locked && worked && log.loadMode !== "time" && (
        <>
          <label className="lbl">Следующий вес</label>
          <DecimalInput label="Следующий вес" value={weight} onValue={onWeight} />
        </>
      )}
      {decision.suggestAddWeight && decision.addWeightTo != null && !locked && (
        <button type="button" className="btn-tiny" style={{ marginTop: 8 }} onClick={() => onWeight(decision.addWeightTo)}>
          Добавить {formatNum(decision.addWeightTo)} кг
        </button>
      )}
    </article>
  );
}
