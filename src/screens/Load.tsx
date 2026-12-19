import { lazy, Suspense, useState } from "react";
import { IconChevron, IconPlus, IconPlot } from "../icons";
import { useNav } from "../nav";
import { useDiary } from "../store";
import { loadRows, loadWeek, localDay, noon, units, type LoadRow } from "../load-week";
import type { Session } from "../types";
import { LoadEditor, pointsLabel, RowButton, useToday } from "./LoadEntry";
import "./load.css";

const LoadOverview = lazy(() => import("./LoadOverview"));

export function LoadScreen() {
  const { sessions, loadEntries, saveLoad, deleteLoad } = useDiary();
  const nav = useNav();
  return <Suspense fallback={<p className="empty">Открываем неделю…</p>}>
    <LoadOverview sessions={sessions} loadEntries={loadEntries} back={nav.pop}
      report={date=>nav.go({name:"progress",date})}
      saveLoad={saveLoad} deleteLoad={deleteLoad} initialDate={nav.route.name === "load" ? nav.route.date : undefined}/>
  </Suspense>;
}

export function LoadShortcut() {
  const diary = useDiary();
  const nav = useNav();
  const [editing, edit] = useState(false);
  const today = useToday();
  const week = loadWeek(loadRows(diary.sessions,diary.loadEntries), today, today);
  const max = Math.max(1, ...week.days.map(d => d.points ?? 0));
  return <div className="load-shortcut">
    <button type="button" aria-label="Нагрузка за неделю" onClick={() => nav.push({ name:"load" })}>
      {!week.points ? <IconPlot className="load-mini-empty"/> : <span className="load-mini" aria-hidden="true">{week.days.map(d =>
        <i key={d.date} style={{ height:d.points ? (d.points / max * 100) + "%" : 3 }}/>)}</span>}
      <span>Нагрузка за неделю<small>
        {week.count === 0 ? "Зал, сквош, степ и гибкость" :
          (week.points ? (week.estimatedMatches ? "≈ " : "") + pointsLabel(week.points) + " ед." : "Указать усилие") +
          (week.rated < week.count ? " · учтено " + week.rated + " из " + week.count : "")}
      </small></span><IconChevron width={16} height={16}/>
    </button>
    <button className="icon-btn" type="button" aria-label="Добавить занятие" onClick={() => edit(true)}><IconPlus/></button>
    {editing && <LoadEditor initialDay={today} saveLoad={diary.saveLoad} deleteLoad={diary.deleteLoad}
      close={day => { edit(false); if (day) nav.push({ name:"load", date:day }); }}/>}
  </div>;
}

export function GymEffort({ session }: { session: Session }) {
  const diary = useDiary();
  const [editing, edit] = useState(false);
  const row = loadRows([session], diary.loadEntries).find(r => r.kind === "gym");
  if (!row) return null;
  const score = units(row);
  return <>
    <button className="row-btn" type="button" onClick={() => edit(true)}>
      <span>{score ? "Нагрузка · " + pointsLabel(score) + " ед." : "Оценить нагрузку"}
        {score && <small>{row.minutes} мин · усилие {row.rpe}/10</small>}</span><IconChevron width={17} height={17}/>
    </button>
    {editing && <LoadEditor row={row} initialDay={row.date} saveLoad={diary.saveLoad}
      deleteLoad={diary.deleteLoad} close={() => edit(false)}/>}
  </>;
}

// A separate list leaves all original gym rows, time totals and edit actions intact.
export function SportsHistory() {
  const diary = useDiary();
  const [editing, edit] = useState<LoadRow | null>(null);
  const rows = loadRows([],diary.loadEntries);
  if (!rows.length) return null;
  const months = new Map<string, LoadRow[]>();
  for (const row of rows) {
    const month = noon(row.date).toLocaleDateString("ru-RU", { month:"long", year:"numeric" });
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(row);
  }
  return <>
    <details className="fold load-past" open={diary.sessions.some(s => s.status === "done") ? undefined : true}>
      <summary>Другие занятия · {rows.length}</summary>
      {Array.from(months, ([month, list]) => <section key={month}>
        <h2 className="section-title">{month}</h2>
        {list.map(row => <RowButton key={row.id} row={row} open={() => edit(row)}/>)}
      </section>)}
    </details>
    {editing && <LoadEditor row={editing} initialDay={localDay()} saveLoad={diary.saveLoad}
      deleteLoad={diary.deleteLoad} close={() => edit(null)}/>}
  </>;
}
