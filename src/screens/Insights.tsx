import { useEffect, useMemo, useRef, useState } from "react";
import type { PeriodMode } from "../analysis/period";
import { buildReport, number, range, type Dataset } from "../analysis/report";
import { shiftDay } from "../load-week";
import { IconBack, IconChevron, IconClose, IconChart, IconLift, IconPlot } from "../icons";
import { LoadPlot, Switch, amount, clock } from "./InsightCharts";
import { Details, LinkRow, titleOf, type View, type Links } from "./InsightDetails";
import "./insights.css";

export type WindowSelection = {mode:PeriodMode;anchor:string|null};
interface Props {
  data:Dataset;
  links?:Links;
  initial?:WindowSelection;
  remember?:(state:WindowSelection)=>void;
}
function Glyph({name}:{name:"method"|"signal"|"next"|"link"}) {
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
    {name==="method"?<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/></>:
      name==="signal"?<><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/></>:
      name==="link"?<><circle cx="8.5" cy="12" r="6.5"/><circle cx="15.5" cy="12" r="6.5"/></>:
      <><rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M8 3v5m8-5v5M4 11h16m-11 5h4"/></>}
  </svg>;
}

function Sheet({view,close,back,children}:{
  view:View;close:()=>void;back?:(()=>void);children:React.ReactNode;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const label=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const d=ref.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  useEffect(()=>{
    ref.current!.scrollTop=0;
    label.current?.focus({preventScroll:true});
  },[view]);
  return <dialog className="ins-sheet" ref={ref} aria-labelledby="ins-title"
    onCancel={e=>{e.preventDefault();(back??close)()}}
    onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div>
      <header>{back && <button type="button" className="icon-btn" onClick={back} aria-label="Назад"><IconBack/></button>}
        <h2 id="ins-title" ref={label} tabIndex={-1}>{titleOf(view)}</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label="Закрыть"><IconClose/></button>
      </header>
      {children}
    </div>
  </dialog>;
}

export default function Insights({data,links={},initial,remember}:Props) {
  const [{mode,anchor},update]=useState<WindowSelection>(initial??{mode:"week",anchor:null});
  const [stack,navigate]=useState<View[]>([]);
  const {today}=data;
  // A visible sheet may hold old references across a midnight rollover or restore.
  useEffect(()=>navigate([]),[today,data.sessions,data.entries,data.program]);
  const report=useMemo(()=>buildReport(data,mode,anchor??today),[data,mode,anchor,today]);
  const {periods,findings}=report;
  const {current:c,previous:p,delta}=periods;
  const latest=c.end===today;
  const change=(m:PeriodMode,a:string|null)=>{
    const next={mode:m,anchor:a && a<today?a:null};
    remember?.(next);
    update(next);
    navigate([]);
  };
  const next=mode==="rolling"?shiftDay(c.end,7):shiftDay(c.end,1);
  const open=(v:View)=>navigate(s=>[...s,v]);
  const close=()=>navigate([]);
  const compare=()=>open({kind:"compare"});
  const last=c.count%10;
  const noun=c.count%100>=11 && c.count%100<=14?"занятий":last===1?"занятие":last>=2 && last<=4?"занятия":"занятий";
  const title=mode==="month"?"Итоги месяца":mode==="week"?"Итоги недели":"Итоги за 7 дней";
  const view=stack.at(-1);
  const description=delta==null ? (!c.count?"Нет записей":!p.count?"Нет прошлых записей":
    c.days.length!==p.days.length?"Разное число дней":"Не все оценки") :
    (c.estimatedMatches+p.estimatedMatches?"≈ ":"")+(delta===0?"Без изменений":(delta>0?"+":"−")+number(Math.abs(delta))+" ед.");
  return <div className="ins">
    <div className="ins-top">
      <h1 className="display">Прогресс</h1>
      <button type="button" className="icon-btn" onClick={()=>open({kind:"method"})} aria-label="Как устроен отчёт"><Glyph name="method"/></button>
    </div>
    <div className="ins-layout">
      <section className="ins-main" aria-label="Нагрузка за период">
        <Switch<PeriodMode> value={mode} choose={m=>change(m,latest?null:c.end)} label="Период"
          options={[["week","Неделя"],["rolling","7 дней"],["month","Месяц"]]}/>
        <div className="ins-range">
          <button type="button" aria-label="Предыдущий период" className="icon-btn" disabled={c.start<="0001-02-01"}
            onClick={()=>change(mode,shiftDay(c.start,-1))}><IconBack/></button>
          <span aria-live="polite">{range(c.start,c.end)} {c.end.slice(0,4)}</span>
          <button type="button" aria-label="Следующий период" className="icon-btn" disabled={latest}
            onClick={()=>change(mode,next)}><IconChevron/></button>
        </div>
        {!latest && <button className="ins-reset" type="button" onClick={()=>change(mode,null)}>К текущему периоду</button>}
        <div className={"ins-hero"+(amount(c).length>=7?" ins-wide-value":"")}>
          <button type="button" onClick={compare} aria-label={"Сравнить нагрузку. "+amount(c)+" ед. "+description}>
            <small>Нагрузка, усл. ед.</small>
            <strong>{amount(c)}</strong>
            <span>{description}</span>
          </button>
          <button type="button" onClick={()=>open({kind:"load"})} aria-label="Занятия и длительность">
            <span><b>{c.count} {noun}</b></span>
            <span>{clock(c)}</span>
          </button>
        </div>
        <LoadPlot report={periods} mode={mode} select={(current,previous)=>open({kind:"day",current,previous})} compare={compare}/>
        {(c.estimatedMatches>0 || c.rated<c.count || c.missingMinutes>0) &&
          <button type="button" className="ins-quality" onClick={()=>open({kind:"load"})}>
            {[c.rated<c.count?"* Учтено "+c.rated+" из "+c.count:null,c.estimatedMatches?"≈ Матчей по оценке "+c.estimatedMatches:null,
              c.missingMinutes?"Есть пропуски времени":null].filter(Boolean).join(" · ")}
          </button>}
      </section>
      <section className="ins-digest" aria-label={title}>
        <h2>{title}</h2>
        {findings.map(f=><button className="ins-thought" key={f.topic} type="button" onClick={()=>open({kind:"finding",item:f})}>
          {f.topic==="Итоги"?<IconPlot/>:f.topic==="Прогресс"?<IconChart/>:<Glyph name={f.topic==="Внимание"?"signal":"next"}/>}
          <span><small>{f.topic==="Итоги"?"Нагрузка":f.topic==="Дальше"?"Следующий шаг":f.topic}</small>{f.text}</span>
          <IconChevron width={17}/>
        </button>)}
      </section>
    </div>
    <section className="ins-more">
      <h2>Подробнее</h2>
      <div>
        <section>
          <LinkRow title="Нагрузка" sub="По видам спорта и дням" tail={<IconPlot/>} select={()=>open({kind:"load"})}/>
          <LinkRow title="Силовые" sub="Упражнения, мышцы и план" tail={<IconLift/>} select={()=>open({kind:"strength"})}/>
        </section>
        <section>
          <LinkRow title="Связи" sub="Что было до и после зала" tail={<Glyph name="link"/>} select={()=>open({kind:"patterns"})}/>
          <LinkRow title="Динамика" sub={mode==="month"?"4, 8 или 12 месяцев":"4, 8 или 12 недель"} tail={<IconChart/>} select={()=>open({kind:"history"})}/>
        </section>
      </div>
      {links.archive && <LinkRow title="Графики упражнений" sub="Вся история по программе" select={links.archive}/>}
      {links.calendar && <LinkRow title="Календарь нагрузки" sub="Записать или исправить занятие" select={()=>links.calendar!(c.end)}/>}
    </section>
    {view && <Sheet view={view} close={close} back={stack.length>1?()=>navigate(s=>s.slice(0,-1)):undefined}>
      {stack.map((v,i)=><div key={i} hidden={v!==view}><Details ctx={{data,report,mode,links,open}} view={v}/></div>)}
    </Sheet>}
  </div>;
}
