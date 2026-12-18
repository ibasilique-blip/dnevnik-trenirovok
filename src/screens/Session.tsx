import { useEffect, useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { ExerciseLog, LoggedSet, Session } from "../types";
import { manualEntry, completeLog, decisionForSessionLog, findSlot, formatLogSummary, formatNum, formatRepRange, performanceSets, slotLabel } from "../logic";
import { beep, holdScreen, releaseScreen, unlockAudio, vibrate } from "../feedback";
import { DecimalInput, RirPicker, Tag, TopBar } from "../parts";

export function SessionScreen() {
  const diary = useDiary();
  const nav = useNav();
  const session = diary.active;
  const program = diary.program;
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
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
        <p className="empty">Нет тренировки.</p>
      </div>
    );
  }
  if (session.reviewing) return <Review session={session} />;

  const step = session.queue[session.cursor];
  if (!step) {
    return (
      <div>
        <TopBar title={session.workoutName} onBack={() => nav.pop()} />
        <p className="empty">Нет подходов.</p>
        <div className="dock">
          <button type="button" className="btn-primary" onClick={() => diary.patchActive((s) => ({ ...s, reviewing: true }))}>
            Завершить
          </button>
        </div>
      </div>
    );
  }

  const log = session.exercises.find((e) => e.slotId === step.slotId);
  if (!log) return null;
  const set = log.sets[step.setIndex];
  const slot = findSlot(program, log.slotId)?.slot;
  const resting = session.restUntil != null;
  const left = session.restUntil ? Math.max(0, session.restUntil - now) : 0;
  const nextStep = session.queue[session.cursor];
  const nextLog = nextStep ? session.exercises.find((e) => e.slotId === nextStep.slotId) : undefined;
  const mark = slotLabel(log);
  const setLine = mark && mark !== "•" ? `${mark} · ${step.setIndex + 1} из ${log.sets.length}` : `${step.setIndex + 1} из ${log.sets.length}`;

  const lastSame = [...diary.sessions]
    .filter((s) => s.status === "done")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .map((s) => s.exercises.find((e) => e.slotId === log.slotId))
    .find((e) => e && (manualEntry(e.contentKey) ? formatLogSummary(e) : performanceSets(e).length));

  function patchSet(recipe: (current: LoggedSet) => LoggedSet) {
    diary.patchActive((s) => ({
      ...s,
      exercises: s.exercises.map((e) =>
        e.slotId !== log!.slotId
          ? e
          : { ...e, techniqueStable: false, sets: e.sets.map((item, index) => (index === step.setIndex ? recipe(item) : item)) },
      ),
    }));
  }

  function valid(): string {
    if (!set) return "Нет подхода";
    if (log!.loadMode === "weight" || log!.loadMode === "assisted") {
      if (set.weight == null) return log!.loadMode === "assisted" ? "Укажите помощь." : "Укажите вес.";
    }
    if (log!.unilateral) {
      if (set.left.reps == null || set.right.reps == null) return "Нужны обе стороны.";
      if (!manualEntry(log!.contentKey) && (set.left.rir == null || set.right.rir == null)) return "Нужен запас обеих сторон.";
    } else {
      if (set.reps == null) return log!.loadMode === "time" ? "Укажите секунды." : "Укажите повторы.";
      if (!manualEntry(log!.contentKey) && set.rir == null) return "Нужен запас.";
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
    setMore(false);
    if (program!.vibrate) vibrate(20);
  }

  function targetLine(): string {
    if (log!.loadMode === "assisted") return `помощь ${formatNum(log!.plannedWeight)} · ${formatRepRange(log!)}`;
    if (log!.loadMode === "bodyweight" && log!.plannedWeight == null) return `свой вес · ${formatRepRange(log!)}`;
    if (log!.loadMode === "time") return formatRepRange(log!);
    return `${formatNum(log!.plannedWeight)} кг · ${formatRepRange(log!)}`;
  }

  const showWeight = log.loadMode === "weight" || log.loadMode === "assisted" || (log.loadMode === "bodyweight" && log.plannedWeight);

  return (
    <div>
      {more ? (
        <div>
          <TopBar title="Ещё" onBack={() => setMore(false)} />
          <button type="button" className="row-btn" onClick={() => nav.push({ name: "detail", workoutId: session.workoutId, slotId: log.slotId })}>
            <span>
              <strong>Техника</strong>
            </span>
          </button>
          {lastSame && <p className="meta">{formatLogSummary(lastSame)}</p>}
          <label className="lbl" htmlFor="ex-note">
            Заметка
          </label>
          <textarea
            id="ex-note"
            className="area"
            value={log.note}
            onChange={(e) =>
              diary.patchActive((s) => ({
                ...s,
                exercises: s.exercises.map((item) => (item.slotId === log.slotId ? { ...item, note: e.target.value } : item)),
              }))
            }
          />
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
              Видео снято
            </label>
          )}
          <button type="button" className="text-btn" onClick={() => diary.patchActive((s) => ({ ...s, reviewing: true, restUntil: null }))}>
            Завершить
          </button>
        </div>
      ) : (
        <div>
          <TopBar
            title={session.workoutName}
            onBack={() => {
              if (resting || session.cursor > 0) {
                diary.patchActive((s) => ({ ...s, restUntil: null, cursor: Math.max(0, s.cursor - 1) }));
                if (!resting && session.cursor === 0) nav.pop();
                if (resting || session.cursor > 0) return;
              }
              nav.pop();
            }}
            action={
              <button type="button" className="text-btn" onClick={() => setMore(true)}>
                Ещё
              </button>
            }
          />
          <h1 className="session-name">{log.name}</h1>
          <p className="set-line">{setLine}</p>
          <p className="target">{targetLine()}</p>

          {showWeight && (
            <>
              <label className="lbl">{log.loadMode === "assisted" ? "Помощь" : "Вес"}</label>
              <div className="weight-row">
                <button
                  type="button"
                  className="round"
                  aria-label="Вес меньше"
                  onClick={() => patchSet((item) => ({ ...item, weight: Math.max(0, (item.weight ?? 0) - (log.increment || 1)) }))}
                >
                  −
                </button>
                <DecimalInput label="Вес" big value={set.weight} onValue={(n) => patchSet((item) => ({ ...item, weight: n }))} />
                <button
                  type="button"
                  className="round"
                  aria-label="Вес больше"
                  onClick={() => patchSet((item) => ({ ...item, weight: (item.weight ?? 0) + (log.increment || 1) }))}
                >
                  +
                </button>
              </div>
            </>
          )}

          {log.unilateral ? (
            <>
              <SideFields
                title="Левая"
                reps={set.left.reps}
                rir={set.left.rir}
                manual={manualEntry(log.contentKey)}
                time={log.loadMode === "time"}
                onReps={(n) => patchSet((item) => ({ ...item, left: { ...item.left, reps: n } }))}
                onRir={(n) => patchSet((item) => ({ ...item, left: { ...item.left, rir: n } }))}
              />
              <SideFields
                title="Правая"
                reps={set.right.reps}
                rir={set.right.rir}
                manual={manualEntry(log.contentKey)}
                time={log.loadMode === "time"}
                onReps={(n) => patchSet((item) => ({ ...item, right: { ...item.right, reps: n } }))}
                onRir={(n) => patchSet((item) => ({ ...item, right: { ...item.right, rir: n } }))}
              />
              {set.left.reps != null && set.right.reps != null && set.left.reps !== set.right.reps && (
                <p className="target">
                  {set.right.reps > set.left.reps ? `левая −${set.right.reps - set.left.reps}` : `правая −${set.left.reps - set.right.reps}`}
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
              {!manualEntry(log.contentKey) && <>
                <label className="lbl">Запас</label>
                <RirPicker value={set.rir} onChange={(n) => patchSet((item) => ({ ...item, rir: n }))} />
              </>}
            </>
          )}

          <div className="dock">
            {error && <p className="error">{error}</p>}
            <button type="button" className="btn-primary" onClick={complete}>
              Подход готов
            </button>
          </div>
        </div>
      )}

      {resting && (
        <div className="rest-host">
          <div className="rest" role="dialog" aria-label="Отдых">
            <div className="clock">{formatClock(left)}</div>
            <p className="meta clamp" style={{ textAlign: "center" }}>
              {nextLog ? nextLog.name : "Итог"}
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
            </div>
            <button type="button" className="btn-primary" onClick={() => diary.patchActive((s) => ({ ...s, restUntil: null }))}>
              Дальше
            </button>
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
  manual,
  onReps,
  onRir,
}: {
  title: string;
  reps: number | null;
  rir: number | null;
  time: boolean;
  manual: boolean;
  onReps: (n: number | null) => void;
  onRir: (n: number) => void;
}) {
  return (
    <fieldset className="side">
      <legend>{title}</legend>
      <div className="weight-row">
        <button type="button" className="round" aria-label={`${title}: меньше`} onClick={() => onReps(Math.max(0, (reps ?? 0) - 1))}>
          −
        </button>
        <DecimalInput label={`${title}: ${time ? "секунды" : "повторы"}`} big value={reps} onValue={onReps} />
        <button type="button" className="round" aria-label={`${title}: больше`} onClick={() => onReps((reps ?? 0) + 1)}>
          +
        </button>
      </div>
      {!manual && <>
        <label className="lbl">Запас</label>
        <RirPicker label={"Запас, " + title} value={rir} onChange={onRir} />
      </>}
    </fieldset>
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
  const decisions = session.exercises.map((log) => decisionForSessionLog(session, log, history, diary.program!));
  const [weights, setWeights] = useState<Record<string, number | null>>({});

  const [note, setNote] = useState(session.note);

  return (
    <div>
      <TopBar title="Итог" onBack={() => diary.patchActive((s) => ({ ...s, reviewing: false }))} />
      <h1 className="display">{session.workoutName}</h1>
      {session.deloadApplied && <p className="meta">Разгрузка. План не меняется.</p>}
      {session.exercises.map((log, index) => (
        <ReviewRow
          key={log.slotId}
          log={log}
          decision={decisions[index]}
          weight={Object.prototype.hasOwnProperty.call(weights, log.slotId) ? weights[log.slotId] : decisions[index].nextWeight}
          locked={session.deloadApplied || !completeLog(session, log) || !findSlot(diary.program!, log.slotId) || (findSlot(diary.program!, log.slotId)?.slot.planEditedAt ?? 0) > session.startedAt}
          onTechnique={(stable) => diary.patchActive((s) => ({ ...s, exercises: s.exercises.map((item) => item.slotId === log.slotId ? { ...item, techniqueStable: stable } : item) }))}
          onWeight={(n) => setWeights((cur) => ({ ...cur, [log.slotId]: n }))}
        />
      ))}
      <label className="lbl" htmlFor="session-note">
        Заметка
      </label>
      <textarea id="session-note" className="area" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dock">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            diary.finishActive(
              note,
              Object.entries(weights).map(([slotId, weight]) => ({ slotId, weight })),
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
  onTechnique,
}: {
  log: ExerciseLog;
  decision: ReturnType<typeof decisionForSessionLog>;
  weight: number | null;
  locked: boolean;
  onWeight: (n: number | null) => void;
  onTechnique: (stable: boolean) => void;
}) {
  if (manualEntry(log.contentKey)) return (
    <article className="card"><h2>{log.name}</h2>
      <p className="hint">{formatLogSummary(log) || "Нет записей"}</p>
      <p className="hint">{decision.reason}</p>
    </article>
  );
  const worked = performanceSets(log).length > 0;
  return (
    <article className="card">
      <h2>{log.name}</h2>
      {worked ? <Tag tag={decision.tag} /> : <p className="meta">Нет полностью записанных подходов</p>}
      {!locked && worked && <label className="check"><input type="checkbox" checked={log.techniqueStable === true} onChange={(e) => onTechnique(e.target.checked)} />Техника стабильна во всех подходах</label>}
      {locked && <p className="hint">{decision.reason}</p>}
      {worked && (
        <details className="fold">
          <summary>Почему</summary>
          <div className="body">
            <p className="hint">{decision.reason}</p>
            {decision.suggestReduce && <p className="hint">Уже в следующем весе.</p>}
          </div>
        </details>
      )}
      {!locked && worked && log.loadMode !== "time" && (
        <>
          <label className="lbl">Дальше</label>
          <div className="weight-row">
            <button type="button" className="round" aria-label="Меньше" onClick={() => onWeight(Math.max(0, (weight ?? 0) - (log.increment || 1)))}>
              −
            </button>
            <DecimalInput label="Следующий вес" big value={weight} onValue={onWeight} />
            <button type="button" className="round" aria-label="Больше" onClick={() => onWeight((weight ?? 0) + (log.increment || 1))}>
              +
            </button>
          </div>
        </>
      )}
      {decision.suggestAddWeight && decision.addWeightTo != null && !locked && (
        <button type="button" className="text-btn" onClick={() => onWeight(decision.addWeightTo)}>
          Поставить {formatNum(decision.addWeightTo)}
        </button>
      )}
    </article>
  );
}
