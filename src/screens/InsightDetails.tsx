import { useMemo, useState, type ReactNode } from "react";
import { plannedSetCount, slotLabel } from "../logic";
import { DEFAULT_MATCH_MINUTES } from "../load-data";
import { HARD_RPE, sportNames, units, type LoadRow } from "../load-week";
import { patterns, patternNote } from "../analysis/patterns";
import type { ExerciseTrend } from "../analysis/strength";
import type { PeriodMode, Span } from "../analysis/period";
import { type Dataset, type Report, type Finding, number, range, rowId, short } from "../analysis/report";
import { type Bucket, amount, clock, LiftPlot, HistoryPlot, Switch } from "./InsightCharts";
import { SportIcon } from "./LoadEntry";
import { IconChevron } from "../icons";
import type { ExerciseLog, Session } from "../types";

export type View =
  | {kind:"strength"|"patterns"|"history"|"method"|"compare"|"load"}
  | {kind:"span"; span:Span}
  | {kind:"finding";item:Finding}
  | {kind:"lift";ex:ExerciseTrend}
  | {kind:"day";current:Bucket;previous?:Bucket};
export const titleOf = (v:View):string => {
  switch(v.kind) {
    case "lift": return v.ex.name;
    case "day": return range(v.current.start,v.current.end);
    case "span": return range(v.span.start,v.span.end)+" "+v.span.end.slice(0,4);
    case "finding": return v.item.topic;
    case "load": return "Распределение нагрузки";
    case "patterns": return "Связи между занятиями";
    case "history": return "Динамика нагрузки";
    case "method": return "Как устроен отчёт";
    case "compare": return "Сравнение периодов";
    case "strength": return "Силовые";
  }
};

export interface Links {
  calendar?:(date:string)=>void;
  session?:(id:string)=>void;
  chart?:(slotId:string)=>void;
  archive?:()=>void;
}
interface Context {
  data:Dataset;
  report:Report;
  mode:PeriodMode;
  open:(v:View)=>void;
  links:Links;
}
const spare=(v:number|null)=>v==null?"—":v===4?"4+":number(v);
function Sets({log,planned}:{log:ExerciseLog;planned:number}) {
  const side=(s:{reps:number|null;rir:number|null})=>(s?.reps==null?"—":number(s.reps))+
    (log.loadMode==="time"?" с":" повт.")+(s?.rir==null?"":" · RIR "+spare(s.rir));
  return <div className="ins-sets">
    <strong>{log.name}</strong>
    <small>Задание · {planned || "?"} × {log.repsAreMax?"макс.":log.repMin+"–"+log.repMax+(log.loadMode==="time"?" с":"")}
      {log.plannedWeight!=null && log.loadMode!=="time"?" · "+(log.loadMode==="assisted"?"помощь ":"")+number(log.plannedWeight)+" кг":""}</small>
    {log.sets.map((s,i)=><div key={i}><span>{i+1}</span>
      <span>{s?.weight!=null && log.loadMode!=="time"?number(s.weight)+" кг":""}</span>
      <span>{log.unilateral?<>Л · {side(s?.left)}<br/>П · {side(s?.right)}</>:side(s)}</span>
    </div>)}
    <small>{log.techniqueStable===true?"Техника подтверждена":"Нет подтверждения техники"}</small>
  </div>;
}
function Source({r,session,slotId,links}:{r:LoadRow;session?:Session;slotId?:string;links:Links}) {
  const approx=r.event?.durations.includes(null)?"≈ ":"";
  const points=units(r);
  const name=r.event?(r.event.format==="club"?"Клубный день":"Турнир") :
    r.kind==="gym"?r.workoutName??"Зал":r.kind==="step"?"Степ-аэробика":sportNames[r.kind];
  const logs=Array.isArray(session?.exercises)?session.exercises.filter(l=>l && Array.isArray(l.sets) && (!slotId || l.slotId===slotId)):[];
  const selected=slotId && r.kind==="gym"?logs.at(0):undefined;
  const setValues=selected?.sets.map(s=>selected.unilateral?
    (s?.left?.reps??"—")+"/"+(s?.right?.reps??"—"):s?.reps??"—");
  return <details className="ins-source">
    <summary><SportIcon kind={r.kind}/><span>{name}{session?.deloadApplied?" · разгрузка":""}
      <small>{short(r.date)} {r.date.slice(0,4)} · {r.minutes==null?"нет времени":approx+r.minutes+" мин"} · {r.rpe==null?"нет RPE":"RPE "+r.rpe}</small>
      {selected && <small className="ins-set-line">{selected.loadMode==="assisted"?"Помощь ":""}
        {selected.loadMode!=="time" && selected.sets[0]?.weight!=null && selected.sets.every(s=>s?.weight===selected.sets[0]?.weight)?number(selected.sets[0].weight)+" кг · ":""}
        {setValues?.join(" · ")}{selected.loadMode==="time"?" с":selected.unilateral?" Л/П":" повт."}</small>}
    </span>{!selected && <b>{points==null?"?":approx+number(points)}</b>}</summary>
    {r.event && <p>Матчи, мин · {r.event.durations.map(n=>n??"≈"+DEFAULT_MATCH_MINUTES).join(" + ")}</p>}
    <p className="ins-note">{points==null?"В сумме нагрузки не учтено":approx+r.minutes+" мин × "+r.rpe+" = "+approx+number(points)+" усл. ед."}</p>
    {logs.map(l=><Sets log={l} key={l.slotId} planned={Array.isArray(session?.queue) && session.queue.every(Boolean)?plannedSetCount(session,l.slotId):0}/>)}
    {session && links.session && <button type="button" className="text-btn" onClick={()=>links.session!(session.id)}>Открыть тренировку</button>}
    {links.calendar && <button type="button" className="text-btn" onClick={()=>links.calendar!(r.date)}>Открыть неделю</button>}
  </details>;
}
function Sources({ctx,rows,slotId}:{ctx:Context;rows:LoadRow[];slotId?:string}) {
  if(!rows.length) return <p className="ins-note">За эти даты нет записей.</p>;
  return <>{rows.map(r=><Source key={rowId(r)} r={r} session={r.kind==="gym"?ctx.data.sessions.find(s=>s.id===r.id):undefined}
    links={ctx.links} slotId={slotId}/>)}</>;
}
export function LinkRow({title,sub,select,tail}:{title:string;sub?:string;select:()=>void;tail?:ReactNode}) {
  return <button type="button" className="ins-link" onClick={select}>
    <span>{title}{sub && <small>{sub}</small>}</span>{tail}<IconChevron width={17} height={17}/>
  </button>;
}
const status:Record<ExerciseTrend["status"],string>={
  up:"Рост", down:"Последний результат ниже",decline:"Два снижения подряд", plateau:"Возможное плато",
  same:"Без изменений",insufficient:"Нет сравнения",deload:"Разгрузка"
};
function StrengthList({ctx}:{ctx:Context}) {
  const {plan,exercises,muscles}=ctx.report.body;
  const [tab,choose]=useState<"lifts"|"muscles"|"plan">("lifts");
  const display=(ex:ExerciseTrend)=>{
    if (exercises.filter(x=>x.name===ex.name).length<2) return ex.name;
    const last=ctx.data.sessions.find(s=>s.id===ex.evidence.at(-1));
    const log=last?.exercises.find(l=>l.slotId===ex.slotId);
    return last && log ? last.workoutName+" · "+slotLabel(log)+" · "+ex.name:ex.name;
  };
  const show=(x:ExerciseTrend)=><LinkRow key={x.slotId} title={display(x)}
    sub={status[x.status]+(x.recordIds.length?" · рекордов за период "+x.recordIds.length:"")}
    select={()=>ctx.open({kind:"lift",ex:x})}/>;
  return <>
    <Switch<"lifts"|"muscles"|"plan"> value={tab} choose={choose} label="Раздел силовых"
      options={[["lifts","Упражнения"],["muscles","Мышцы"],["plan","План"]]}/>
    {!plan.sessionIds.length?<p>За период нет завершённых силовых тренировок.</p>:<>
      {tab==="lifts" && <>
        <p className="ins-note">Последнее выполнение за период сравниваем с предыдущим подходящим занятием, даже если оно было раньше.</p>
        {exercises.map(show)}
      </>}
      {tab==="muscles" && <>
        <p className="ins-note">Выполненные подходы на основные мышцы. Один подход может относиться к нескольким группам. Рост и спад считаем по упражнениям.</p>
        {muscles.map(m=><details className="ins-fold" key={m.id}>
          <summary>{m.name} · {m.sets} подх.</summary>
          <p>С ростом — {m.improved}, с устойчивым снижением — {m.declining}.</p>
          {exercises.filter(x=>m.slotIds.includes(x.slotId) && x.muscles.includes(m.id)).map(show)}
        </details>)}
        {!muscles.length && <p>Для этих упражнений нет разметки мышц.</p>}
      </>}
      {tab==="plan" && <>
        <p className="ins-note">По сохранённым заданиям завершённых тренировок. В дневнике нет календаря обязательных посещений.</p>
        <dl className="ins-list">
          <dt>Выполнено подходов</dt><dd>{plan.planned?plan.completed+" из "+plan.planned:"—"}</dd>
          <dt>В рамках задания</dt><dd>{plan.verifiable?plan.matched+" из "+plan.verifiable:"—"}</dd>
          <dt>Разгрузочных занятий</dt><dd>{plan.deloads}</dd>
          <dt>Без подтверждения техники</dt><dd>{plan.unconfirmed}</dd>
          <dt>Без данных о плане</dt><dd>{plan.unknown}</dd>
          <dt>Вне сравнения</dt><dd>{plan.excluded}</dd>
        </dl>
        <p className="ins-note">Проверяем вес и диапазон в каждом подходе, для односторонних упражнений — обе стороны. Для пробных подходов без заданного веса отмечаем только выполнение. Последние три строки считают записи упражнений, они могут пересекаться.</p>
        <Sources ctx={ctx} rows={ctx.report.periods.current.rows.filter(r=>r.kind==="gym")}/>
      </>}
    </>}
    {ctx.links.archive && <LinkRow title="Все упражнения программы" select={ctx.links.archive}/>}
  </>;
}
function Relations({ctx}:{ctx:Context}) {
  const {sessions,entries,program}=ctx.data;
  const end=ctx.report.periods.current.end;
  const list=useMemo(()=>patterns(sessions,entries,end,program),[sessions,entries,end,program]);
  const [slot,chooseSlot]=useState(list[0]?.slotId);
  const [key,choose]=useState(list[0]?.key);
  const options=list.filter(v=>v.slotId===slot);
  const item=options.find(v=>v.key===key)??options[0];
  const labels=new Map(list.map(v=>[v.slotId,v.name]));
  return <>
    <p className="ins-note">26 недель по {short(end)} {end.slice(0,4)}. Совпадение не доказывает причину.</p>
    {!item?<p>Нет подходящих силовых за этот интервал. Для сравнения нужны повторные записи одного упражнения.</p>:<>
      <label className="ins-select">Упражнение
        <select value={item.slotId} onChange={e=>chooseSlot(e.target.value)}>
          {[...labels].map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="ins-select">Условия
        <select value={item.key} onChange={e=>choose(e.target.value)}>
          {options.map(v=><option key={v.key} value={v.key}>{v.title}{v.ready?"":" · мало данных"}</option>)}
        </select>
      </label>
      <div key={slot+key}>
        <p className="ins-lead" aria-live="polite">{item.text}</p>
        <p className="ins-note">{item.detail}</p>
        {[item.exposed,item.control].map(group=><details key={group.label} className="ins-fold">
          <summary>{group.label} · {group.n}</summary>
          {!group.n && <p>Подходящих пар пока нет.</p>}
          {group.cases.slice().reverse().map(sample=><details key={sample.id} className="ins-case">
            <summary>{short(sample.date)} · {{up:"выше",down:"ниже",same:"без изменений"}[sample.change]}
              <small>{sample.context}</small></summary>
            <p className="ins-note">Силовые · {short(sample.priorDate)} и {short(sample.date)}</p>
            <Sources ctx={ctx} slotId={slot} rows={ctx.report.rows.filter(r=>r.kind==="gym" && [sample.id,sample.priorId].includes(r.id))}/>
            <p className="ins-note">Занятия в интервале</p>
            <Sources ctx={ctx} rows={sample.rows}/>
          </details>)}
        </details>)}
      </div>
      <p className="ins-note">{patternNote}</p>
    </>}
  </>;
}

function LoadBreakdown({s,ctx}:{s:Span;ctx:Context}) {
  return <>
    <div className="ins-result"><strong>{amount(s)} ед.</strong><span>{clock(s)}</span></div>
    <p className="ins-note">{range(s.start,s.end)} · занятий {s.count} · с оценкой {s.rated}</p>
    {s.kinds.map(k=><details className="ins-fold" key={k.kind}>
      <summary>{sportNames[k.kind]} · {k.count}<small>{clock(k)} · {amount(k)} ед.{k.matches?" · матчей "+k.matches:""}</small></summary>
      <Sources ctx={ctx} rows={k.rows}/>
    </details>)}
    <dl className="ins-list">
      <dt>Дней без записей</dt><dd>{s.emptyDays} из {s.days.length}</dd>
      <dt>Тяжёлых подряд</dt><dd>{s.heavyRun}{s.rated<s.count?"*":""}</dd>
      <dt>Пик за день</dt><dd>{s.peakShare!=null && s.peakDate?(s.estimatedMatches?"≈ ":"")+Math.round(s.peakShare*100)+"% · "+short(s.peakDate):"—"}</dd>
      <dt>Время неизвестно</dt><dd>{s.missingMinutes}</dd>
      <dt>Матчей с оценкой времени</dt><dd>{s.estimatedMatches} из {s.matches}</dd>
    </dl>
    {s.heavyRun>0 && <p className="ins-note">Самая длинная серия · {range(s.heavyDates[0],s.heavyDates.at(-1)!)}. В каждый день есть RPE от {HARD_RPE}/10.</p>}
    {s.rated<s.count && <p>* Пропуски могут менять сумму и длину серии. Долю пикового дня не считаем.</p>}
    {s.estimatedMatches>0 && <p>≈ За неизвестный матч взято {DEFAULT_MATCH_MINUTES} минут. Известное время сохраняется.</p>}
    <p className="ins-note">Показываем полноту записанных занятий. Дневник не может проверить, все ли тренировки внесены.</p>
    {ctx.links.calendar && <LinkRow title="Календарь нагрузки" select={()=>ctx.links.calendar!(s.end)}/>}
  </>;
}
function Method() {
  return <>
    <p>Нагрузка за занятие — длительность в минутах × общая оценка усилия от 1 до 10. За период складываем известные значения.</p>
    <p>У турнира и клубного дня учитываем только матчи. Для неизвестного времени берём {DEFAULT_MATCH_MINUTES} минут за матч. Знак ≈ и штриховка обозначают такие оценки.</p>
    <p>«?» означает отсутствие оценки, «*» — пропуски. Дни без записей не считаем отдыхом. Тяжёлым в дневнике назван день с хотя бы одной оценкой от {HARD_RPE}/10.</p>
    <p>Незавершённую неделю сравниваем с теми же днями прошлой. «7 дней» заканчиваются выбранной датой. Если длительность периодов разная или оценок не хватает, разницу не показываем.</p>
    <p>В силовых сравниваем полные записи при сходном задании с подтверждённой техникой. Два снижения подряд при прежнем весе отмечаем отдельно. Четыре одинаковых результата ниже верхней цели могут указывать на плато.</p>
    <p>Нагрузка и распределение занятий помогают проверить расписание. По ним нельзя установить причину спада, рассчитать восстановление или риск травмы. Отчёт не меняет план тренера.</p>
  </>;
}

export function Details({ctx,view}:{ctx:Context;view:View}) {
  const {report,mode,open,links}=ctx;
  const {current:c, previous:p,delta}=report.periods;
  const exercise=(id:string|undefined)=>report.body.exercises.find(x=>x.slotId===id);
  switch(view.kind) {
    case "method":return <Method/>;
    case "patterns":return <Relations ctx={ctx}/>;
    case "strength":return <StrengthList ctx={ctx}/>;
    case "span":return <LoadBreakdown ctx={ctx} s={view.span}/>;
    case "load":return <LoadBreakdown ctx={ctx} s={c}/>;
    case "history":return <HistoryPlot mode={mode} end={c.end} rows={report.rows} show={span=>open({kind:"span",span})}/>;
    case "finding":{
      const item=view.item, ex=exercise(item.slotId);
      return <>
        <h3>{item.text}</h3><p>{item.detail}</p>
        {ex && <p className="ins-note">Повторы и секунды суммируем по подходам. Запас — минимальный за тренировку.</p>}
        {ex && <LinkRow title="График упражнения" sub={ex.name} select={()=>open({kind:"lift",ex})}/>}
        {!ex && item.topic==="Прогресс" && <LinkRow title="Силовые" select={()=>open({kind:"strength"})}/>}
        {item.ids.length>0 && <>
          <p className="ins-note">Записи в основе вывода · {item.ids.length}</p>
          <Sources ctx={ctx} rows={report.rows.filter(r=>item.ids.includes(rowId(r)))} slotId={item.slotId}/>
        </>}
        {!item.ids.length && <p className="ins-note">{range(c.start,c.end)} · {c.count} занятий</p>}
      </>;
    }
    case "day": return <>{[view.current,view.previous].map((d,i)=>d && <section key={i}>
      <h3>{i?range(d.start,d.end):"Нагрузка"}{d.count?" · "+amount(d)+" ед.":""}</h3>
      <Sources ctx={ctx} rows={d.rows}/></section>)}</>;
    case "compare":return <>
      <p className="ins-note">{report.periods.partial?"Текущий период ещё идёт. Показаны только прошедшие даты, включая сегодняшний день.":"Сравнение двух последовательных периодов."}</p>
      {[c,p].map(s=><LinkRow key={s.start} title={range(s.start,s.end)+" "+s.end.slice(0,4)}
        sub={s.count+" зан. · "+clock(s)+" · с оценкой "+s.rated+" из "+s.count}
        tail={<b>{amount(s)}</b>} select={()=>open({kind:"span",span:s})}/>)}
      <p>{delta==null?(c.days.length!==p.days.length?"Разное число дней. Разницу сумм не показываем.":"Для разницы нужны записи с оценками в обоих периодах без пропусков."):
        "Изменение нагрузки · "+(c.estimatedMatches+p.estimatedMatches?"≈ ":"")+(delta>0?"+":"")+number(delta)+" усл. ед."}</p>
      <p className="ins-note">Сравнивай дни по парам столбцов. Если текущий день ещё не закончен, его итог может измениться.</p>
    </>;
    case "lift":{
      const ex=view.ex;
      const ids=new Set([...ex.evidence,...ex.recordIds,...ex.excluded.map(a=>a.id)]);
      return <>
        <h3>{status[ex.status]}{ex.record?" · личный рекорд":""}</h3><p>{ex.reason}</p>
        <LiftPlot ex={ex} source={point=><Sources ctx={ctx} slotId={ex.slotId} rows={report.rows.filter(r=>r.kind==="gym" && r.id===point.id)}/>}/>
        {!!ex.recordIds.length && <details className="ins-fold"><summary>Личные рекорды · {ex.recordIds.length}</summary>
          <Sources ctx={ctx} slotId={ex.slotId} rows={report.rows.filter(r=>r.kind==="gym" && ex.recordIds.includes(r.id))}/></details>}
        <details className="ins-fold"><summary>Основание сравнения</summary>
          {ex.excluded.map(a=><p key={a.id}>{short(a.date)} · {a.reason}</p>)}
          <Sources ctx={ctx} slotId={ex.slotId} rows={report.rows.filter(r=>r.kind==="gym" && ids.has(r.id))}/>
        </details>
        {links.chart && <LinkRow title="История упражнения" select={()=>links.chart!(ex.slotId)}/>}
      </>;
    }
  }
}
