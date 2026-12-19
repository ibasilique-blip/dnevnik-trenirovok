import { useEffect, useId, useLayoutEffect, useMemo, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { ExerciseLog, LoggedSet, Session } from "../types";
import { manualEntry, completeLog, decisionForSessionLog, findSlot, formatNum, performanceSets, slotLabel } from "../logic";
import { holdScreen, releaseScreen, unlockAudio, vibrate } from "../feedback";
import { DecimalInput, RirPicker, Tag, TopBar } from "../parts";
import { atStep, briefName, kg, prescription, recorded, setProblem, timerText } from "../orientation";
import { summary } from "./History";
import { IconCheck, IconChevron, IconHistory, IconBook } from "../icons";

import { changeTimer, completeStep, correctPrevious, effectivePlan, endRest, neighbour, pendingAdvice,
  resetTarget, respond, skipped, undoPause } from "../live-session";
import { LiveOffer } from "./LiveOffer";

export function SessionScreen() {
  const diary = useDiary();
  const session = diary.active;
  const nav = useNav();
  const [more, showMore] = useState(false);
  const [warn, warnUser] = useState(false);
  const [now, tick] = useState(Date.now);
  const rest = session?.restUntil;
  const program = diary.program!;
  const ctx = useMemo(() => ({ program, sessions: diary.sessions, loadEntries: diary.loadEntries ?? [] }),
    [program, diary.sessions, diary.loadEntries]);
  const advice = useMemo(() => session && pendingAdvice(session, ctx), [session, ctx]);
  useEffect(() => {
    void holdScreen();
    const wake = () => {if (document.visibilityState === "visible") {void holdScreen(); tick(Date.now());}};
    document.addEventListener("visibilitychange", wake);
    return () => {document.removeEventListener("visibilitychange",wake);releaseScreen()};
  }, []);
  useEffect(() => {
    if (!rest) return;
    const refresh = () => tick(Date.now());
    refresh();
    const id = window.setInterval(refresh, 500);
    return () => window.clearInterval(id);
  }, [rest]);
  useLayoutEffect(() => {
    window.scrollTo(0,0);
    warnUser(false);
  }, [session?.cursor,session?.reviewing,more,!!rest]);
  if (!session) return <TopBar title="Нет активной тренировки" onBack={nav.pop}/>;
  if (session.reviewing) return <Review session={session}/>;
  const item = atStep(session);
  if (!item) return <><TopBar title={session.workoutName} onBack={()=>nav.go({name:"home"})}/>
    <p className="empty">Не удалось найти подход. Вернитесь к плану тренировки.</p></>;
  const {log, set, step, index} = item;
  const slot = findSlot(program, log.slotId)?.slot;
  const plan = effectivePlan(log, step.setIndex);
  const prev = atStep(session, neighbour(session, -1));
  const next = atStep(session, neighbour(session, 1));
  const problem = setProblem(log,set);
  const variant = log.name.slice(briefName(log.name).length).trim().replace(/^\(|\)$/g,"");
  const manual = manualEntry(log.contentKey);
  const time = log.loadMode === "time";
  const weightLabel = log.loadMode === "assisted" ? "Помощь" : "Вес";
  const last = !next;
  const done = session.queue.filter((_,i) => i < session.cursor && !skipped(session,i)).length;
  const ordinal = slotLabel(log);
  const showWeight = log.loadMode === "weight" || log.loadMode === "assisted" || (log.loadMode === "bodyweight" && log.plannedWeight != null);
  const lastSet = diary.sessions.filter(s=>s.status==="done").sort((a,b)=>(b.finishedAt??0)-(a.finishedAt??0))
    .map(s=>s.exercises.find(l=>l.slotId===log.slotId && l.contentKey===log.contentKey && l.loadMode===log.loadMode && l.unilateral===log.unilateral))
    .map(l=>l?.sets[step.setIndex]).find(s=>s && !setProblem(log,s));
  const goHome = () => nav.go({name:"home"});
  const detail = () => nav.push({name:"detail",workoutId:session.workoutId,slotId:log.slotId});
  const patch = (change:Partial<ExerciseLog>) => diary.patchActive(s=>({...s,exercises:s.exercises.map(e=>e.slotId===log.slotId ? {...e,...change} : e)}));
  const patchSet = (recipe: (set: LoggedSet) => LoggedSet) => diary.patchActive(s=>({...s,
    exercises:s.exercises.map(e=>e.slotId!==log.slotId ? e : {...e,techniqueStable:false,
      sets:e.sets.map((v,i)=>i===step.setIndex ? recipe(v) : v)})}));
  const adjust = (seconds:number) => {
    const at = Date.now();
    diary.patchActive(s => changeTimer(s, seconds, at));
  };
  const reply = (accept: boolean) => {
    const at = Date.now();
    if (advice) diary.patchActive(s => respond(s, ctx, advice, accept, at));
  };
  const previous = () => {
    showMore(false);
    diary.patchActive(correctPrevious);
  };
  const complete = () => {
    if (problem) {
      warnUser(true);
      const missing = Array.from(document.querySelectorAll<HTMLElement>(".record .set-row")).find(row => {
        const field = row.querySelector("input");
        if (!field) return !row.querySelector('[aria-pressed="true"]');
        return !field.value || (row.closest(".side, .set-fields") && !Number.isInteger(Number(field.value.replace(",", "."))));
      });
      if (missing && (missing.getBoundingClientRect().bottom>window.innerHeight-150 || missing.getBoundingClientRect().top<0))
        missing.scrollIntoView({block:"center"});
      return;
    }
    if (program.sound) unlockAudio();
    const at = Date.now();
    tick(at);
    diary.patchActive(s => completeStep(s, session.cursor, ctx, at));
    if (program.vibrate) vibrate(20);
  };

  if (more) return <section className="more-set">
    <TopBar title={session.workoutName} onBack={()=>showMore(false)}/>
    <h2>{briefName(log.name)}</h2>
    {slot && <button type="button" className="row-btn" onClick={detail}>Техника и план<IconChevron/></button>}
    <label htmlFor="set-note" className="lbl">Заметка об упражнении</label>
    <textarea id="set-note" className="area" value={log.note} onChange={e=>patch({note:e.target.value})}/>
    {slot?.needsVideo && <label className="check"><input type="checkbox" checked={log.videoDone} onChange={()=>{
      patch({videoDone:!log.videoDone});diary.patchSlot(session.workoutId,log.slotId,{videoDone:!log.videoDone});
    }}/>Видео для тренера снято</label>}
    {prev && <button type="button" className="row-btn" onClick={previous}><span>Исправить прошлый подход<small>{briefName(prev.log.name)}</small></span><IconHistory/></button>}
    <button type="button" className="row-btn" onClick={goHome}><span>Свернуть тренировку<small>Можно продолжить с этого подхода</small></span><IconChevron/></button>
    <button type="button" className="row-btn" disabled={!recorded(session)}
      onClick={()=>{showMore(false);diary.patchActive(s=>({...endRest(s),reviewing:true}))}}>
      <span>Завершить досрочно<small>{recorded(session) ? "Проверить записи перед сохранением" : "Пока нет заполненных подходов"}</small></span><IconChevron/></button>
    <div className="dock"><button type="button" className="btn-primary" onClick={()=>showMore(false)}>Вернуться к подходу</button></div>
  </section>;

  const head = <header className="flow-top">
    <button type="button" className="minor" onClick={goHome} aria-label="Свернуть тренировку"><IconChevron width={22} height={22}/>{session.workoutName}</button>
    <button type="button" className="minor" onClick={()=>showMore(true)}>Ещё</button>
  </header>;
  const track = <div className="track" role="progressbar" aria-label="Выполнено подходов" aria-valuemin={0} aria-valuenow={done} aria-valuemax={session.queue.length}>
    {session.queue.map((_,i)=><i key={i} className={skipped(session,i)?"skipped":i<session.cursor?"passed":i===session.cursor?"now":""}/>)}
  </div>;
  const technique = slot && <button type="button" className="minor technique" onClick={detail}><IconBook width={17} height={17}/>Техника</button>;
  if (rest != null) return <section className={"flow rest-screen" + (advice || session.livePause?.applied ? " has-live" : "")}>
    {head}{track}
    <div className="timer-face">
      <h1 aria-live="polite">{now < rest ? "Отдых" : "Время следующего подхода"}</h1>
      <div role="timer" className="timer-num">{timerText(rest-now)}</div>
      <div className="timer-options">
        <button type="button" className="btn-ghost" disabled={now>=rest} onClick={()=>adjust(-15)}>−15 с</button>
        {advice?.kind !== "rest" && <button type="button" className="btn-ghost" onClick={()=>adjust(30)}>+30 с</button>}
      </div>
    </div>
    <LiveOffer session={session} advice={advice} onReply={reply} onUndo={() => diary.patchActive(undoPause)}/>
    <div className="after-rest">
      <div className="upcoming">Далее · {ordinal} · Подход {step.setIndex+1} из {log.sets.length}</div>
      <h2>{briefName(log.name)}</h2>
      <div className="plan-line"><span>{plan !== log && "Сегодня · "}{prescription(plan)}</span>{technique}</div>
    </div>
    <div className="dock">
      {prev && <button type="button" className="minor correct" onClick={previous}><IconHistory width={17} height={17}/>Исправить прошлый подход</button>}
      <button type="button" className={advice ? "btn-ghost live-continue" : "btn-primary"} onClick={()=>diary.patchActive(endRest)}>{now<rest?"Пропустить отдых":"К подходу"}</button>
    </div>
  </section>;

  return <section className="flow">
    {head}{track}
    <div className="position" aria-live="polite">
      <span>{ordinal!=="•" && log.letter && <b>{ordinal} · </b>}Упражнение {index+1} из {session.exercises.length}</span>
      <span>Подход {step.setIndex+1} из {log.sets.length}</span>
    </div>
    <div className="perform">
      <div className="instructions">
        <h1>{briefName(log.name)}</h1>
        {variant && <p className="variation">{variant}</p>}
        <div className="plan-line"><span>{plan === log ? "План" : "Сегодня"} · {prescription(plan)}</span>{technique}</div>
        {plan !== log && <div className="live-original"><span>План · {prescription(log)}</span>
          <button type="button" className="minor live-undo" onClick={() => diary.patchActive(s => resetTarget(s, log.slotId))}>Вернуть план</button></div>}
        {slot?.weightNote && <p className="variation">{slot.weightNote}</p>}
        {lastSet && <p className="past-value">В прошлый раз · {lastSet.weight!=null?kg(lastSet.weight)+" × ":""}
          {log.unilateral ? lastSet.left.reps+" слева, "+lastSet.right.reps+" справа" : lastSet.reps}{log.loadMode==="time"?" с":""}</p>}
      </div>
      <div className="record set-entry" key={session.cursor}>
          {showWeight && (
            <SetNumber
              caption={`${weightLabel}, кг`}
              label={weightLabel}
              value={set.weight}
              step={log.increment || 1}
              onChange={(n) => patchSet((item) => ({ ...item, weight: n }))}
            />
          )}

          {log.unilateral ? (
            (["left", "right"] as const).map((side) => (
              <SideFields
                key={side}
                onCopy={side === "right" && set.left.reps != null && Number.isInteger(set.left.reps)
                  && (manual || set.left.rir != null) && set.right.reps == null && set.right.rir == null
                  ? () => patchSet(item => ({ ...item, right: { reps: item.left.reps, rir: manual ? null : item.left.rir } }))
                  : undefined}
                title={side === "left" ? "Левая" : "Правая"}
                reps={set[side].reps}
                otherReps={set[side === "left" ? "right" : "left"].reps}
                rir={set[side].rir}
                manual={manual}
                time={time}
                onReps={(n) => patchSet((item) => ({ ...item, [side]: { ...item[side], reps: n } }))}
                onRir={(n) => patchSet((item) => ({ ...item, [side]: { ...item[side], rir: n } }))}
              />
            ))
          ) : (
            <SideFields
              reps={set.reps}
              rir={set.rir}
              manual={manual}
              time={time}
              onReps={(n) => patchSet((item) => ({ ...item, reps: n }))}
              onRir={(n) => patchSet((item) => ({ ...item, rir: n }))}
            />
          )}
        {!manual && !time && <details className="rir-help"><summary>Как оценить запас?</summary>
          <p>Сколько повторов ещё получилось бы сделать с той же техникой? Если ни одного, выберите 0. Если четыре или больше, выберите 4+.</p></details>}
      </div>
    </div>
    <div className="dock">
      {warn && problem ? <p className="error" role="alert">{problem}</p> :
        <p className="next-step">{next ? <>Далее <span>· {slotLabel(next.log)} {briefName(next.log.name)}</span></> : "Далее · Итоги тренировки"}</p>}
      <button type="button" className="btn-primary" onClick={complete}><IconCheck/>{last?"К итогам":"Подход готов"}</button>
    </div>
  </section>;
}

function SetNumber({ caption, label, value, step = 1, onChange }: {
  caption: string;
  label: string;
  value: number | null;
  step?: number;
  onChange: (n: number | null) => void;
}) {
  const id = useId();
  const changeBy = (delta: number) => onChange(Math.max(0, Math.round(((value ?? 0) + delta) * 1000) / 1000));
  return (
    <div className="set-row">
      <label htmlFor={id}>{caption}</label>
      <div className="set-stepper">
        <button type="button" aria-label={`${label}, меньше`} onClick={() => changeBy(-step)}>
          −
        </button>
        <DecimalInput id={id} label={label} big value={value} onValue={onChange} />
        <button type="button" aria-label={`${label}, больше`} onClick={() => changeBy(step)}>
          +
        </button>
      </div>
    </div>
  );
}

function SideFields({ title, reps, otherReps, rir, time, manual, onReps, onRir, onCopy }: {
  title?: "Левая" | "Правая";
  onCopy?: () => void;
  reps: number | null;
  otherReps?: number | null;
  rir: number | null;
  time: boolean;
  manual: boolean;
  onReps: (n: number | null) => void;
  onRir: (n: number) => void;
}) {
  const unit = time ? "Секунды" : "Повторы";
  const fields = (
    <>
      <SetNumber caption={unit} label={title ? `${title}: ${unit.toLowerCase()}` : unit} value={reps} onChange={onReps} />
      {!manual && (
        <div className="set-row">
          <span>Запас</span>
          <RirPicker label={title ? `Запас, ${title}` : "Запас"} value={rir} onChange={onRir} />
        </div>
      )}
    </>
  );

  if (!title) return <div className="set-fields">{fields}</div>;
  return (
    <fieldset className="side">
      <legend>
        <span className={title === "Левая" ? "side-left" : "side-right"} aria-hidden="true" />
        {title}
      </legend>
      {onCopy && <button type="button" className="side-copy" onClick={onCopy}
        aria-label="Как слева. Скопировать значения для правой стороны">Как слева</button>}
      {reps != null && otherReps != null && reps < otherReps && (
        <span className="side-diff">На {formatNum(otherReps - reps)} {time ? "с" : "повт."} меньше</span>
      )}
      {fields}
    </fieldset>
  );
}

function Review({ session }: { session: Session }) {
  const diary = useDiary();
  const nav = useNav();
  const history = diary.sessions.filter((s) => s.status === "done" && s.id !== session.id);
  const decisions = session.exercises.map((log) => decisionForSessionLog(session, log, history, diary.program!));
  const [weights, setWeights] = useState<Record<string, number | null>>({});

  const note = session.note;
  const count = recorded(session);
  const untouched = session.exercises.filter(l=> !l.sets.some(s=>l.unilateral ? s.left.reps!=null || s.right.reps!=null : s.reps!=null));
  const advances = diary.program?.workouts[diary.program.nextIndex]?.id === session.workoutId;

  return (
    <div className="review">
      <TopBar title="Итоги" onBack={() => diary.patchActive(s => s.livePause?.applied ? undoPause(s) : { ...s, reviewing: false })} />
      <h1 className="display">{session.workoutName}</h1>
      {session.livePause?.applied && <LiveOffer session={session} advice={null} onReply={() => {}} onUndo={() => diary.patchActive(undoPause)}/>}
      <p className="meta">Записано {count} из {session.queue.length} подходов</p>
      {count < session.queue.length && <p className="hint">{advances ? "После сохранения откроется следующая тренировка. " : ""}План для незавершённых упражнений останется прежним.</p>}
      {session.deloadApplied && <p className="meta">Разгрузка. План не меняется.</p>}
      {session.exercises.map((log, index) => !untouched.includes(log) && (
        <ReviewRow
          key={log.slotId}
          log={log}
          decision={decisions[index]}
          weight={Object.prototype.hasOwnProperty.call(weights, log.slotId) ? weights[log.slotId] : decisions[index].nextWeight}
          locked={!!log.liveAdjusted || session.deloadApplied || !completeLog(session, log) || !findSlot(diary.program!, log.slotId) || (findSlot(diary.program!, log.slotId)?.slot.planEditedAt ?? 0) > session.startedAt}
          onTechnique={(stable) => diary.patchActive((s) => ({ ...s, exercises: s.exercises.map((item) => item.slotId === log.slotId ? { ...item, techniqueStable: stable } : item) }))}
          onWeight={(n) => setWeights((cur) => ({ ...cur, [log.slotId]: n }))}
        />
      ))}
      {untouched.length>0 && <details className="fold">
        <summary>Без записей · {untouched.length}</summary>
        {untouched.map(l=><p key={l.slotId} className="hint">{briefName(l.name)}</p>)}
      </details>}
      <label className="lbl" htmlFor="session-note">
        Заметка
      </label>
      <textarea id="session-note" className="area" value={note} onChange={(e) => { const value = e.target.value; diary.patchActive(s=>({...s,note:value})); }} />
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
          Сохранить тренировку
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
      <p className="hint">{summary(log) || "Нет записей"}</p>
      <p className="hint">{decision.reason}</p>
    </article>
  );
  const worked = performanceSets(log).length > 0;
  return (
    <article className="card">
      <h2>{log.name}</h2>
      {worked ? <><p className="hint">{summary(log)}</p>{!locked && <Tag tag={decision.tag}/>}</> : <p className="meta">Подход заполнен частично · {summary(log)}</p>}
      {!locked && worked && <label className="check"><input type="checkbox" checked={log.techniqueStable === true} onChange={(e) => onTechnique(e.target.checked)} />Техника стабильна во всех подходах</label>}
      {locked && worked && <p className="hint">{decision.reason}</p>}
      {worked && !locked && (
        <details className="fold">
          <summary>{log.loadMode==="time"?"Как рассчитан план":weight==null ? (log.loadMode==="bodyweight" ? "Свой вес · Изменить" : log.loadMode==="assisted" ? "Указать противовес" : "Указать следующий вес") : (log.loadMode==="assisted" ? "Противовес · " : "Дальше · ")+kg(weight)}</summary>
          <div className="body">
            <p className="hint">{decision.reason}</p>
            {decision.suggestReduce && <p className="hint">Уже в следующем весе.</p>}
          </div>
      {log.loadMode !== "time" && (
        <>
          <label className="lbl">{log.loadMode === "assisted"?"Следующий противовес, кг":"Следующий вес, кг"}</label>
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
          Выбрать {formatNum(decision.addWeightTo)} кг
        </button>
      )}
        </details>
      )}
    </article>
  );
}
