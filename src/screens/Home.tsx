import { useEffect, useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { createSession, deloadDue, estimateMinutes, formatRepRange, groupSlots, slotLabel } from "../logic";
import { atStep, briefName, exercises, kg, prescription, recorded, setProblem, sets, timerText } from "../orientation";
import { IconCheck, IconChevron, IconClose, IconEdit, IconPlay, IconTime } from "../icons";
import type { Session, Workout } from "../types";
import { LoadShortcut } from "./Load";
import { effectivePlan, skipped } from "../live-session";
import { Plates } from "./Plates";

function RestLabel({until}:{until:number}) {
  const [now,tick] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => tick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  return <>{until > now ? "Отдых " + timerText(until-now) : "Отдых завершён"}</>;
}

export function Plan({session, workout, live = false}: {session: Session; workout:Workout; live?:boolean}) {
  const nav = useNav();
  const current = live && !session.reviewing ? atStep(session)?.log.slotId : null;
  const groups = groupSlots(session.exercises.map(log => ({ ...log, id:log.slotId })));
  return <section className="plan-list">
    <div className="plan-top">
      <h2>Упражнения</h2>
      {!live && <button type="button" className="minor" onClick={()=>nav.push({name:"edit",workoutId:workout.id})}><IconEdit width={17} height={17}/>Изменить</button>}
    </div>
    {!groups.length && <p className="empty">Выберите «Изменить», чтобы добавить упражнение из каталога.</p>}
    {groups.map(group => <div className={"block" + (group.length > 1 ? " linked" : "")} key={group[0].id}>
      {group.map(log => {
        const slot = workout.slots.find(s=>s.id===log.id);
        const isCurrent = current === log.id;
        const completed = live && log.liveStopped == null && (session.reviewing ? log.sets.every(set => !setProblem(log,set)) : !session.queue.slice(session.cursor).some(t => t.slotId===log.id));
        const weight = log.plannedWeight;
        return <button type="button" key={log.id} disabled={!slot}
          className={"entry"+(isCurrent?" current":"")+(completed?" complete":"")}
          aria-current={isCurrent ? "step":undefined}
          onClick={()=>nav.push({name:"detail",workoutId:workout.id,slotId:log.id})}>
          <span className="mark">{completed ? <IconCheck width={18} height={18} aria-hidden={false} aria-label="Выполнено"/> : slotLabel(log)}</span>
          <span className="exercise"><strong>{briefName(log.name)}</strong>
            <small>{isCurrent && <b>Сейчас · </b>}{log.liveStopped != null && "Досрочно · "}{log.sets.length} × {log.repsAreMax?"макс.":formatRepRange(log)}{log.unilateral?" на сторону":""}{slot?.trial?" · проба":""}</small>
          </span>
          <span className="load">{log.loadMode==="time" ? "" : weight == null ?
            log.loadMode==="bodyweight" ? "Свой вес" : "—" :
            <>{log.loadMode==="assisted" && <small>Помощь</small>}{kg(weight)}</>}</span>
          <IconChevron width={16} height={16}/>
        </button>;
      })}
    </div>)}
  </section>;
}

export function HomeScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const active = diary.active;
  const next = program.workouts[program.nextIndex] ?? program.workouts[0];
  const chosen = nav.route.name === "home" ? nav.route.workoutId : undefined;
  const workout = program.workouts.find(w=>w.id===(active?.workoutId ?? chosen)) ?? next;
  const chooser = useRef<HTMLDialogElement>(null);
  const [toast, setToast] = useState(nav.route.name === "home" && nav.route.toast === true);
  const [discard, setDiscard] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);
  if (!workout) return <p className="empty">В программе нет тренировок. В настройках можно восстановить план.</p>;
  const session = active ?? createSession(program, workout.id, "preview");
  const i = program.workouts.indexOf(workout);
  const focus = active && atStep(active);
  const today = focus && effectivePlan(focus.log, focus.step.setIndex);
  const doneCount = !active ? 0 : active.reviewing ? recorded(active)
    : active.queue.filter((_,i) => i < active.cursor && !skipped(active,i)).length;
  const minutes = estimateMinutes(session.exercises.map(l=>({unilateral:l.unilateral,sets:l.sets.length})),program.restSeconds);
  const start = () => {
    if (!active) diary.startWorkout(workout.id);
    nav.push({name:"session"});
  };
  return <div className="overview">
    <section className="launch">
      <div className="intro">
        <h1>{active ? session.workoutName : <button type="button" className="workout-title"
          aria-label={workout.name + ". Сменить тренировку"} aria-haspopup="dialog" onClick={()=>chooser.current?.showModal()}>
          {workout.name}<IconChevron className="down" width={26} height={26}/></button>}</h1>
        <div className="facts">
          {active ? <><span>{doneCount} из {active.queue.length} подходов</span>
            <span>{active.reviewing ? "Итоги" : active.restUntil ? <RestLabel until={active.restUntil}/> : "В процессе"}</span></> :
            <><span>{exercises(session.exercises.length)}</span><span>{sets(session.queue.length)}</span>
            <span><IconTime width={16} height={16}/>≈{minutes} мин</span></>}
        </div>
      </div>
      {!active ? <Plates current={i} count={program.workouts.length}/> :
        <div className="resume-state">
          <progress max={active.queue.length || 1} value={doneCount} aria-label="Выполнено подходов"/>
          <h2>{active.reviewing ? "Проверить итоги" : focus ? briefName(focus.log.name) : "Завершить тренировку"}</h2>
          {focus && !active.reviewing && <p className="meta">Подход {focus.step.setIndex+1} из {focus.log.sets.length}</p>}
          {focus && today && today !== focus.log && !active.reviewing && <p className="meta">Сегодня · {prescription(today)}</p>}
        </div>}
      {!active && workout.id!==next.id && <button type="button" className="minor" onClick={()=>nav.go({name:"home"})}>По плану — {next.name.toLowerCase()}</button>}
      {!active && <Deload/>}
      <LoadShortcut/>
      <div className="dock over-tabs launch-button">
        <button type="button" className="btn-primary" disabled={!active && !session.queue.length} onClick={start}>
          {active?.reviewing ? <IconCheck/> : <IconPlay/>}
          {active ? active.reviewing ? "К итогам" : "Продолжить тренировку" : "Начать тренировку"}
        </button>
      </div>
    </section>
    <Plan session={session} workout={workout} live={!!active}/>
    {active && <div className="reset-area">
      {discard ? <div className="banner" role="alert">
        <strong>Удалить начатую тренировку?</strong><p className="hint">Записанные в ней подходы пропадут. История останется.</p>
        <div className="row"><button type="button" className="btn-ghost" onClick={()=>setDiscard(false)}>Оставить</button>
          <button type="button" className="text-btn danger" onClick={()=>{setDiscard(false);diary.discardActive();nav.go({name:"home"});}}>Удалить</button></div>
      </div> : <button type="button" className="minor discard" onClick={()=>setDiscard(true)}>Сбросить тренировку</button>}
    </div>}
    <dialog ref={chooser} className="chooser" aria-labelledby="choose-title" onClick={e=>{if(e.target===chooser.current) chooser.current.close()}}>
      <div>
        <div className="plan-top"><h2 id="choose-title">Выбрать тренировку</h2>
          <button type="button" aria-label="Закрыть" className="icon-btn" onClick={()=>chooser.current?.close()}><IconClose/></button></div>
        {program.workouts.map((w,j) => <button key={w.id} type="button" className="row-btn" aria-pressed={i===j}
          onClick={()=>{chooser.current?.close();nav.go({name:"home",workoutId:w.id})}}>
          <Plates current={j} count={program.workouts.length}/>
          <span><strong>{w.name}</strong><small>{exercises(w.slots.length)}{w.id===next.id?" · По плану":""}</small></span>
          {i===j && <IconCheck/>}
        </button>)}
      </div>
    </dialog>
    {toast && <div className="toast" role="status">Тренировка сохранена</div>}
  </div>;
}

function Deload() {
  const {program,patchProgram} = useDiary();
  if (!program) return null;
  if (program.deload) return <div className="row deload-info">
    <span>Разгрузка · осталось {program.deload.sessionsLeft}</span>
    <button type="button" className="minor" onClick={()=>patchProgram(p=>({...p,deload:null,lastDeloadAt:Date.now()}))}>Закончить</button>
  </div>;
  if (!deloadDue(program)) return null;
  return <details className="fold"><summary>Запланировать разгрузку</summary>
    <p className="hint">На четыре тренировки число подходов уменьшится на 40%. Вес можно снизить на 10%.</p>
    <div className="row">
      {[1,0.9].map(weightFactor=><button key={weightFactor} type="button" className="btn-tiny"
        onClick={()=>patchProgram(p=>({...p,deload:{sessionsLeft:4,setFactor:0.6,weightFactor}}))}>
        {weightFactor===1?"Только подходы":"Подходы и вес"}</button>)}
      <button type="button" className="text-btn" onClick={()=>patchProgram(p=>({...p,deloadSnoozeUntil:Date.now()+7*86400000}))}>Через неделю</button>
    </div></details>;
}
