import { useMemo, useState, type ReactNode } from "react";
import { IconBack, IconChevron, IconPlus } from "../icons";
import type { LoadEntry, Session, SportKind } from "../types";
import { HARD_RPE, loadRows, loadTip, loadWeek, monday, noon, shiftDay, sportNames,
  type LoadWeek, type LoadRow } from "../load-week";
import { DEFAULT_MATCH_MINUTES } from "../load-data";
import { dateLabel, matchText, LoadEditor, LoadSheet, pointsLabel, RowButton, SportIcon, sports, useToday, type LoadActions } from "./LoadEntry";

const approx = (group: { estimatedMatches: number }) => group.estimatedMatches ? "≈ " : "";
const clock = (minutes: number) => [minutes >= 60 ? Math.floor(minutes / 60) + " ч" : "",
  minutes % 60 ? minutes % 60 + " мин" : ""].filter(Boolean).join(" ");
function countText(count: number) {
  const units = count % 10;
  return count + " " + (count % 100 >= 11 && count % 100 <= 14 ? "занятий" :
    units === 1 ? "занятие" : units >= 2 && units <= 4 ? "занятия" : "занятий");
}

function range(week: LoadWeek, today: string) {
  const { start, end } = week;
  const sameMonth = start.slice(0,7) === end.slice(0,7);
  const year = start.slice(0,4) !== today.slice(0,4) || end.slice(0,4) !== today.slice(0,4);
  const startYear = start.slice(0,4) !== end.slice(0,4) ? " " + start.slice(0,4) : "";
  return (sameMonth ? noon(start).getDate() : dateLabel(start) + startYear) + "–" +
    dateLabel(end) + (year ? " " + end.slice(0,4) : "");
}

function Chart({ week, today, selected, choose }: {
  week: LoadWeek; today: string; selected: string | null; choose: (day: string) => void;
}) {
  const max = Math.max(1, ...week.days.map(d => d.points ?? 0));
  return <div className={"load-chart" + (week.count ? "" : " load-blank")} role="group" aria-label="По дням, в условных единицах">
    {week.days.map(d => {
      const future = d.date > today;
      const partial = d.rated < d.count;
      const text = future ? "впереди" : !d.count ? "нет записей" : (d.points ? approx(d) + d.points + " ед." : "") +
        (partial ? " есть занятия без оценки" : "");
      return <button type="button" key={d.date} aria-label={dateLabel(d.date) + ", " + text}
        disabled={future} aria-pressed={selected === d.date} aria-current={d.date === today ? "date" : undefined}
        onClick={() => choose(d.date)}>
        <span className="load-plot">
          <span className="load-value">{d.points ? approx(d) + d.points : d.count ? "?" : ""}{partial && d.points ? "*" : ""}</span>
          <span className={d.points ? "load-bar" : "load-baseline"}
            style={d.points ? { height:(d.points / max * 100) + "%" } : {}} />
        </span>
        <span className="load-day">{d.label}</span>
      </button>;
    })}
  </div>;
}

function Method({ close }: { close: () => void }) {
  return <LoadSheet title="Как считаем нагрузку" close={close}>
    <div className="load-method">
      <p>После занятия оцени, насколько тяжело оно далось в целом, от 1 до 10. Умножаем минуты на эту оценку и складываем результаты за неделю.</p>
      <strong>60 мин сквоша × 7 = 420 усл. ед.</strong>
      <p>В турнире и клубном дне считаем только время на корте. За каждый матч без указанного времени берём {DEFAULT_MATCH_MINUTES} минут. Значок ≈ показывает, где осталась такая оценка.</p>
      <strong>15 + {DEFAULT_MATCH_MINUTES} + 30 ≈ 65 мин игры</strong>
      <p>Оцени усилие за все матчи вместе. С усилием 8 такой турнир даст примерно 520 единиц. Он попадёт в дневник как одно занятие.</p>
      <p>Для группового степа на платформе умножаем полную длительность занятия на усилие.</p>
      <p>Для зала берём время из истории. Его можно уточнить здесь. Запас повторов в подходах остаётся отдельным показателем.</p>
      <p>Знак «?» означает, что оценки нет. Звёздочка у числа — есть ещё занятие без оценки. Время учитываем, баллы добавим после оценки.</p>
      <p>Усилие от {HARD_RPE}/10 считаем высоким. Отмечаем, если такие занятия совпали или шли два дня подряд. При трёх и более занятиях проверяем, пришлось ли хотя бы 60% нагрузки на один день.</p>
      <p>Это ориентиры для расписания. Сумма не показывает готовность к тренировке или риск травмы. Веса и план остаются прежними.</p>
    </div>
  </LoadSheet>;
}

function BySport({ week, edit }: { week: LoadWeek; edit: (row: LoadRow) => void }) {
  return <>{week.kinds.map(group => <details className="fold load-group" key={group.kind}>
    <summary>
      <SportIcon kind={group.kind}/>
      <span><strong>{group.kind === "step" ? "Степ-аэробика" : sportNames[group.kind]}</strong>
        <small>{countText(group.count)}{group.minutes > 0 && " · " + approx(group) + clock(group.minutes)}</small>
        {group.matches > 0 && <small>{matchText(group.matches)}{group.estimatedMatches > 0 && " · по оценке " + group.estimatedMatches}</small>}</span>
      <b>{group.points ? approx(group) + pointsLabel(group.points) : "?"}{group.points && group.rated < group.count ? "*" : ""}</b>
    </summary>
    {group.rows.map(row => <RowButton key={row.id} row={row} open={() => edit(row)}/>)}
  </details>)}</>;
}

export interface LoadViewProps extends LoadActions {
  sessions: Pick<Session, "id" | "status" | "startedAt" | "finishedAt" | "workoutName">[];
  loadEntries: LoadEntry[];
  back?: () => void;
  initialDate?: string;
  demo?: ReactNode;
  report?: (date:string)=>void;
  asOf?: string;
}

export default function LoadOverview({ sessions, loadEntries, back, saveLoad, deleteLoad, initialDate, demo, report, asOf }: LoadViewProps) {
  const deviceDay = useToday();
  const today = asOf ?? deviceDay;
  const [anchor, setAnchor] = useState<string | null>(initialDate ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const [grouped, setGrouped] = useState(false);
  const [editor, setEditor] = useState<LoadRow | SportKind | null>(null);
  const [help, setHelp] = useState(false);
  const rows = useMemo(() => loadRows(sessions, loadEntries), [sessions, loadEntries]);
  const week = loadWeek(rows, anchor ?? today, today);
  const current = week.start === monday(today);
  const visibleDay = week.days.find(day => day.date === selected);
  const displayed = visibleDay?.rows ?? week.rows;
  const tip = loadTip(week);
  const showWeek = (day: string) => {
    setAnchor(monday(day) === monday(today) ? null : day);
    setSelected(null);
  };
  const initialDay = visibleDay?.date ?? (current ? today : week.end);
  const missing = week.rows.find(row => row.rpe === null);
  return <div className="load-view">
    <header className="load-header">
      {back && <button className="icon-btn" type="button" aria-label="Назад" onClick={back}><IconBack/></button>}
      <h1>Нагрузка</h1>
      {demo}
      {report && <button type="button" className="text-btn" onClick={()=>report(current ? today : week.end)}>Отчёт</button>}
      <button className="icon-btn" type="button" aria-label="Как считаем нагрузку" onClick={() => setHelp(true)}>
        <svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v2" />
        </svg>
      </button>
    </header>
    <div className="load-columns">
      <div className="load-summary">
        <div className="load-range">
          <button type="button" className="icon-btn" aria-label="Предыдущая неделя"
            onClick={() => showWeek(shiftDay(week.start,-7))}><IconBack/></button>
          <div aria-live="polite">{range(week,today)}</div>
          <button type="button" className="icon-btn" aria-label="Следующая неделя" disabled={current}
            onClick={() => showWeek(shiftDay(week.start,7))}><IconChevron/></button>
        </div>
        {!current && <button type="button" className="load-current" onClick={() => showWeek(today)}>К текущей неделе</button>}
        {week.count > 0 && <div className="load-metrics" aria-live="polite">
          <div><strong>{week.estimatedMatches > 0 && <em>≈</em>}{week.points ? pointsLabel(week.points) : "—"}</strong> усл. ед.</div>
          <div>{countText(week.count)}{week.minutes > 0 && <span>{approx(week)}{clock(week.minutes)}{week.missingMinutes > 0 && " +"}</span>}</div>
        </div>}
        {missing && <button className="load-partial minor" type="button" onClick={() => setEditor(missing)}>
          В сумме учтено {week.rated} из {week.count} · добавить оценку <IconChevron width={15} height={15}/>
        </button>}
        <Chart week={week} today={today} selected={visibleDay?.date ?? null}
          choose={day => { setSelected(day === selected ? null : day); setGrouped(false); }}/>
        <aside className="load-tip" aria-live="polite">
          <h2>{tip.title}</h2><p>{tip.text}</p>
        </aside>
        {week.count > 0 && <div className="dock load-dock">
          <button type="button" className="btn-primary" onClick={() => setEditor("squash")}><IconPlus/>Добавить занятие</button>
        </div>}
      </div>
      <section className="load-list">
        {week.count === 0 && <div className="load-quick">
          <h2>{visibleDay ? dateLabel(visibleDay.date) : "Быстрая запись"}</h2>
          {sports.map(kind => <button key={kind} type="button" className="row-btn" onClick={() => setEditor(kind)}>
            <SportIcon kind={kind}/><span>{sportNames[kind]}</span><IconPlus width={20} height={20}/>
          </button>)}
        </div>}
        {week.count > 0 && <>
          <div className="plan-top">
            <h2>{visibleDay ? dateLabel(visibleDay.date) : grouped ? "По видам" : "Занятия"}</h2>
            {visibleDay ? <button type="button" className="minor" onClick={() => setSelected(null)}>Вся неделя</button> :
              <button type="button" className="minor" onClick={() => setGrouped(!grouped)}>
                {grouped ? "По датам" : "По видам"}
              </button>}
          </div>
          {!displayed.length ? <p className="hint">В этот день записей нет.</p> :
            grouped ? <BySport week={week} edit={setEditor}/> : displayed.map(row =>
              <RowButton key={row.kind + ":" + row.id} row={row} open={() => setEditor(row)} />)}
        </>}
      </section>
    </div>
    {editor && <LoadEditor asOf={asOf} row={typeof editor === "string" ? undefined : editor} initialDay={initialDay}
      initialKind={typeof editor === "string" ? editor : undefined}
      saveLoad={saveLoad} deleteLoad={deleteLoad} close={date => {
        setEditor(null);
        if (date && (monday(date) !== week.start || (visibleDay && date !== selected))) showWeek(date);
      }}/>}
    {help && <Method close={() => setHelp(false)}/>}
  </div>;
}
