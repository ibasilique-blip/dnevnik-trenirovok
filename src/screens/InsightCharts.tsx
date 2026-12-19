import { useMemo, useState, type ReactNode } from "react";
import { noon, shiftDay, totals, weekdays, type LoadRow } from "../load-week";
import { trend, type PeriodMode, type PeriodReport, type Span } from "../analysis/period";
import { type ExerciseTrend, type StrengthPoint } from "../analysis/strength";
import { number, range, short } from "../analysis/report";
import { IconBack, IconChevron } from "../icons";

type Total = ReturnType<typeof totals>;
export function amount(t:Total) {
  return t.points == null ? t.count ? "?" : "—" :
    (t.estimatedMatches ? "≈ " : "") + number(t.points) + (t.rated < t.count ? "*" : "");
}
export function clock(t:Total) {
  if(!t.minutes) return "—";
  const h = Math.floor(t.minutes/60), m=t.minutes%60;
  return (t.estimatedMatches ? "≈ " : "") + [h && h+" ч",m && m+" мин"].filter(Boolean).join(" ") + (t.missingMinutes?" +":"");
}
export function Switch<T extends string | number>({options,value,choose,label}:{
  options:[T,string][]; value:T; choose:(v:T)=>void; label:string;
}) {
  return <div className="ins-switch" role="group" aria-label={label}>
    {options.map(([k,name])=><button key={k} type="button" aria-pressed={value===k} onClick={()=>choose(k)}>{name}</button>)}
  </div>;
}
export type Bucket = Total & {start:string;end:string;rows:LoadRow[]};
export function buckets(span:Span, monthly:boolean) {
  const step=monthly?7:1;
  const groups:Bucket[]=[];
  for(let i=0;i<span.days.length;i+=step) {
    const days=span.days.slice(i,i+step);
    const rows=days.flatMap(d=>d.rows);
    groups.push({...totals(rows),start:days[0].date,end:days.at(-1)!.date,rows});
  }
  return groups;
}
function Bar({t,max,old=false}:{t?:Total;max:number;old?:boolean}) {
  const known=t?.points != null;
  return <span className={"ins-bar"+(old?" old":"")+(t?.estimatedMatches?" estimated":"")+(known?"":" missing")}
    style={{height: known ? Math.max(3,100*t.points!/max)+"%" : "3px"}}>
    {t && t.rated<t.count && <i>{known?"*":"?"}</i>}
  </span>;
}
export function LoadPlot({report,mode,select,compare}:{
  report:PeriodReport;mode:PeriodMode;select:(bucket:Bucket,prior?:Bucket)=>void;compare:()=>void;
}) {
  const {current:c,previous:p}=report;
  const month=mode==="month";
  const paired=c.days.length===p.days.length;
  const a=buckets(c,month), b=paired?buckets(p,month):[];
  const max=Math.max(1,...[...a,...b].map(t=>t.points??0));
  const n=month?a.length:7;
  return <>
    <div className="ins-plot" role="group" aria-label={paired?"Сравнение нагрузки по датам":"Нагрузка по датам"}>
      {Array.from({length:n},(_,i)=>{
        const cur=a[i], prior=b[i];
        const day=shiftDay(c.start,i*(month?7:1));
        const label=month?(i*7+1)+(cur && cur.end!==cur.start?"–"+noon(cur.end).getDate():"") :
          weekdays[(noon(day).getDay()+6)%7];
        return <button type="button" key={i} disabled={!cur}
          aria-label={cur ? range(cur.start,cur.end)+", "+amount(cur)+" усл. ед."+(prior?", ранее "+amount(prior):""):"Период ещё не наступил"}
          onClick={()=>select(cur,prior)}>
          <span className="ins-pair"><Bar t={cur} max={max}/>{cur && prior && <Bar t={prior} max={max} old/>}</span>
          <span>{label}</span>
        </button>;
      })}
    </div>
    <button className="ins-key" onClick={compare} type="button">
      <span>{range(c.start,c.end)}</span>{paired?<span>{range(p.start,p.end)}</span>:<b>Сравнение</b>}<IconChevron width={16}/>
    </button>
  </>;
}
export function HistoryPlot({rows,mode,end,show}:{
  rows:LoadRow[];mode:PeriodMode;end:string;show:(s:Span)=>void;
}) {
  const [count,setCount]=useState<4|8|12>(8);
  const [metric,set]=useState<"points"|"minutes"|"count">("points");
  const series=useMemo(()=>trend(rows,end,count,mode),[rows,end,count,mode]);
  const monthly=mode==="month";
  const value=(s:Span)=>metric==="points"?amount(s):metric==="minutes"?clock(s):number(s.count);
  const [index,select]=useState<number|null>(null);
  const active=index??series.length-1;
  const s=series[active];
  const max=Math.max(1,...series.map(v=>v[metric]??0));
  return <>
    <Switch<4|8|12> value={count} choose={n=>{select(null);setCount(n)}} label="Горизонт"
      options={([4,8,12] as const).map(n=>[n,n+(monthly?(n===4?" месяца":" месяцев"):(n===4?" недели":" недель"))])}/>
    <Switch<"points"|"minutes"|"count"> value={metric} choose={set} label="Показатель"
      options={[["points","Нагрузка"],["minutes","Время"],["count","Занятия"]]}/>
    <div className="ins-result" aria-live="polite">
      <strong>{value(s)} {metric==="points"?"ед.":""}</strong>
      <span>{range(s.start,s.end)} {s.end.slice(0,4)}</span>
    </div>
    <div className="ins-history">{series.map((v,i)=>
      <button type="button" key={v.start} aria-label={range(v.start,v.end)+" · "+value(v)} aria-pressed={active===i}
        onClick={()=>select(i)}>
        <span className="ins-pair"><Bar t={{...v,points:!v[metric]?null:v[metric],
          rated:metric==="points"?v.rated:metric==="minutes"?v.count-v.missingMinutes:v.count,
          estimatedMatches:metric==="count"?0:v.estimatedMatches}} max={max}/></span>
      </button>)}</div>
    <Axis left={short(series[0].start)} right={short(end)} index={active} last={series.length-1} step={select}/>
    <p className="ins-note">{monthly?"Календарные месяцы":mode==="rolling"?"Семидневные интервалы":"Недели с понедельника"}. Последний столбец заканчивается {short(end)}.
      {" "}Пустой столбец означает отсутствие значения. «?» — нет оценки, «*» — есть пропуски, «≈» и штриховка — расчётное время.</p>
    <button className="btn-ghost" type="button" onClick={()=>show(s)}>Записи за период</button>
  </>;
}
function Axis({left,right,index,last,step}:{left:string;right:string;index:number;last:number;step:(i:number)=>void}) {
  return <div className="ins-axis">
    <button className="icon-btn" type="button" disabled={index===0} aria-label="Ранее" onClick={()=>step(index-1)}><IconBack/></button>
    <span>{left}</span><span>{right}</span>
    <button className="icon-btn" type="button" disabled={index===last} aria-label="Позже" onClick={()=>step(index+1)}><IconChevron/></button>
  </div>;
}

type Metric="weight"|"reps"|"volume"|"rir"|"sides";
export function LiftPlot({ex,source}:{ex:ExerciseTrend;source:(p:StrengthPoint)=>ReactNode}) {
  const pts=ex.points;
  const timed=ex.mode==="time", assist=ex.mode==="assisted";
  const metrics:[Metric,string][]=[];
  if(!timed && pts.some(p=>p.weight!=null && (p.weight>0 || ex.mode!=="bodyweight")))
    metrics.push(["weight",assist?"Помощь":ex.mode==="bodyweight"?"Доп. вес":"Вес"]);
  metrics.push(["reps",timed?"Секунды":"Повторы"]);
  if(ex.mode==="weight" || ex.unilateral) metrics.push(["volume","Объём"]);
  metrics.push(["rir","RIR"]);
  if(ex.unilateral) metrics.push(["sides","Л / П"]);
  const [metric,set]=useState<Metric>(pts.length>1 && pts.at(-2)?.weight === pts.at(-1)?.weight?"reps":metrics[0][0]);
  const [active,select]=useState(pts.length-1);
  if(!pts.length) return null;
  const values=pts.map(p=>metric==="sides"?[p.left!,p.right!]:[p[metric]!]);
  const low=Math.min(...values.flat()),high=Math.max(...values.flat());
  const x=(i:number)=>pts.length===1?160:10+300*i/(pts.length-1);
  const y=(v:number)=>high===low?72:126-(v-low)/(high-low)*108;
  const unit=metric==="weight"?" кг":metric==="volume"&&ex.mode==="weight"?" кг·повт.":metric==="rir"?"":timed?" с":" повт.";
  const label=(v:number)=>metric==="rir" && v===4?"4+":number(v);
  const p=pts[active];
  return <>
    <Switch<Metric> options={metrics} value={metric} choose={set} label="Метрика упражнения"/>
    <div className="ins-result" aria-live="polite"><strong>
      {values[active].map((v,i)=><span key={i}>{metric==="sides"?(i?"  /  П ":"Л "):""}{label(v)}</span>)}{unit}
    </strong><span>{short(p.date)} {p.date.slice(0,4)}</span></div>
    <svg className="ins-line" viewBox="0 0 320 144" role="img" aria-label="По порядку тренировок. Для выбора даты используй кнопки под графиком."
      onClick={e=>{
        const rect=e.currentTarget.getBoundingClientRect();
        const idx=Math.round(((e.clientX-rect.left)/rect.width*320-10)/300*(pts.length-1));
        select(Math.min(pts.length-1,Math.max(0,idx)));
      }}>
      {[18,72,126].map(v=><line key={v} x1={0} x2={320} y1={v} y2={v} stroke="var(--line)"/>)}
      <line x1={x(active)} x2={x(active)} y1="1" y2="143" stroke="var(--muted)" strokeDasharray="3 4"/>
      {values[0].map((_,j)=><g key={j} fill={j?"var(--text)":"var(--accent)"}>
        <polyline points={values.map((v,i)=>x(i)+","+y(v[j])).join(" ")} fill="none" strokeWidth={2.4}
          stroke={j?"var(--text)":"var(--accent)"} strokeDasharray={j?"5 4":undefined} strokeLinejoin="round"/>
        {values.map((v,i)=><circle key={i} cx={x(i)} cy={y(v[j])} r={i===active?5.5:2.7} stroke="var(--elev)"/>)}
      </g>)}
    </svg>
    <Axis left={short(pts[0].date)} right={short(pts.at(-1)!.date)} index={active} last={pts.length-1} step={select}/>
    <p className="ins-note">{metric==="rir"?"Минимальный запас за тренировку. Верхняя отметка — 4 и более.":
      metric==="sides"?"Суммы по сторонам. Бирюзовая — левая, пунктир — правая.":
      metric==="volume"?(ex.mode==="weight"?"Сумма веса × повторы.":"Общий результат.")+(ex.unilateral?" Обе стороны вместе.":""):
      metric==="weight"?(assist?"Меньше помощи означает больше самостоятельной работы при прочих равных.":"Рабочий вес на всех подходах."):
      "Сумма за тренировку."+(ex.unilateral?" В каждом подходе берём меньшее из двух значений.":"")}
      {" "}По горизонтали — последовательность занятий в одной версии задания.</p>
    {source(p)}
  </>;
}
