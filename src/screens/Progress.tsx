import { lazy, Suspense, useState } from "react";
import { useDiary } from "../store";
import { useNav, type Route } from "../nav";
import type { ExerciseLog, LoadMode } from "../types";
import { bestEpley, findSlot, formatNum, formatRepRange, manualEntry, sessionVolume, sideTotals, topSetWeight } from "../logic";
import { TopBar } from "../parts";
import { IconChevron } from "../icons";
import { briefName, kg } from "../orientation";
import "./records.css";
import type { WindowSelection } from "./Insights";
import { useToday } from "./LoadEntry";

const Insights = lazy(() => import("./Insights"));
const selection = new WeakMap<Route, WindowSelection>();

type Mode = "weight" | "e1rm" | "volume" | "reps" | "sides";
const shortDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
const dateTime = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fullDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
const number = (n: number) => formatNum(n).replace(".", ",");
// The previous route object remains on the stack while the chart is open.
const selectedWorkout = new WeakMap<Route, string>();

function recorded(log: ExerciseLog) {
  const sets = log.sets.filter(set => log.unilateral ?
    set.left.reps != null || set.right.reps != null : set.reps != null);
  return sets.length ? { ...log, sets } : null;
}

function total(log: ExerciseLog) {
  return log.sets.reduce((sum, set) => sum + (set.reps ?? 0) + (set.left.reps ?? 0) + (set.right.reps ?? 0), 0);
}

function result(log: ExerciseLog) {
  if (log.loadMode === "time") return number(total(log)) + " с";
  const weight = topSetWeight(log);
  if (weight != null && (log.loadMode !== "bodyweight" || weight > 0)) {
    return kg(weight);
  }
  return number(total(log)) + " повт.";
}

export function ProgressScreen() {
  const { program, sessions, loadEntries } = useDiary();
  const nav = useNav();
  const today = useToday();
  const initial = selection.get(nav.route) ?? {
    mode: "week" as const, anchor: nav.route.name === "progress" ? nav.route.date ?? null : null,
  };
  return <Suspense fallback={<p className="empty">Собираем отчёт…</p>}>
    <Insights data={{program:program!, sessions, entries:loadEntries, today}} key={nav.route.name === "progress" ? nav.route.date : undefined}
      initial={initial} remember={value=>selection.set(nav.route,value)} links={{
        archive:()=>nav.push({name:"exercises"}),
        chart:slotId=>nav.push({name:"chart",slotId}),
        calendar:date=>nav.push({name:"load",date}),
        session:sessionId=>nav.push({name:"sessionDetail",sessionId}),
      }}/>
  </Suspense>;
}

export function ExerciseIndex() {
  const { program, sessions } = useDiary();
  const nav = useNav();
  const workouts = program!.workouts;
  const done = sessions.filter(s => s.status === "done").sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  const [selected, select] = useState(selectedWorkout.get(nav.route) ?? done[0]?.workoutId);
  const current = workouts.find(w => w.id === selected) ?? workouts[program!.nextIndex] ?? workouts[0];
  const known = new Set(workouts.flatMap(w => w.slots.map(s => s.id)));
  const last = new Map<string, { at: number; log: ExerciseLog }>();
  const orphans = new Map<string, string>();
  for (const session of done) {
    for (const log of session.exercises) {
      if (!known.has(log.slotId) && !orphans.has(log.slotId)) orphans.set(log.slotId, log.name);
      if (last.has(log.slotId)) continue;
      const saved = recorded(log);
      if (saved) last.set(log.slotId, { at: session.finishedAt ?? session.startedAt, log: saved });
    }
  }
  if (!current) return <p className="empty">В программе нет тренировок.</p>;
  const hasResults = current.slots.some(s => last.has(s.id));
  const previous = done.find(s => s.workoutId === current.id);
  return (
    <div className="records">
      <TopBar title="Графики упражнений" onBack={nav.pop}/>
      <p className="meta" aria-live="polite">{previous ?
        "Последняя запись — " + fullDate.format(previous.finishedAt ?? previous.startedAt) :
        done.length ? "Этой тренировки пока нет в истории." :
        "После первой тренировки здесь появятся результаты по каждому упражнению."}</p>
      <div className="records-switch">
        <h2>{current.name}</h2>
        <div role="group" aria-label="Выбрать тренировку" className="records-choice">
          {workouts.map((workout, i) => (
            <button key={workout.id} type="button" aria-label={workout.name} aria-pressed={current.id === workout.id}
              onClick={() => { selectedWorkout.set(nav.route, workout.id); select(workout.id); }}>{i + 1}</button>
          ))}
        </div>
      </div>
      <section aria-label={current.name}>
        {!current.slots.length ? <p className="empty">В этой тренировке нет упражнений.</p> : (
          <div className="records-labels"><span>Упражнение</span><span>{hasResults ? "В прошлый раз" : "План"}</span></div>
        )}
        {current.slots.map(slot => {
          const entry = last.get(slot.id);
          return (
            <button key={slot.id} type="button" className="row-btn records-link"
              onClick={() => nav.push({ name: "chart", slotId: slot.id })}>
              <span>
                <strong>{briefName(slot.name)}</strong>
                {entry && <small>{shortDate.format(entry.at)}
                  {entry.log.loadMode === "assisted" ? " · помощь" : entry.log.loadMode === "time" ? " · всего" : ""}
                </small>}
              </span>
              <span className="records-number">
                {entry ? result(entry.log) : hasResults ? <span title="Нет записей">—</span> :
                  <span>{slot.sets} × {slot.repsAreMax ? "макс." : formatRepRange(slot)}</span>}
              </span>
              <IconChevron width="17" height="17" />
            </button>
          );
        })}
      </section>
      {!!orphans.size && <details className="fold">
        <summary>Вне программы · {orphans.size}</summary>
        {[...orphans].map(([id, name]) => (
          <button key={id} type="button" className="row-btn records-link" onClick={() => nav.push({ name: "chart", slotId: id })}>
            <strong>{name}</strong>
            <span className="records-number">{last.has(id) ? result(last.get(id)!.log) : "—"}</span>
            <IconChevron width="17" height="17" />
          </button>
        ))}
      </details>}
    </div>
  );
}

function readings(log: ExerciseLog, mode: Mode): number[] {
  if (mode === "sides") {
    const pair = sideTotals(log);
    return pair ? [pair.left, pair.right] : [];
  }
  if (mode === "volume") return [sessionVolume(log) || total(log)];
  if (mode === "reps") {
    const reps = log.unilateral
      ? Math.min(...log.sets.map(s => s.left.reps ?? s.right.reps ?? Infinity))
      : Math.max(...log.sets.map(s => s.reps ?? 0));
    return Number.isFinite(reps) ? [reps] : [];
  }
  const value = mode === "weight" ? topSetWeight(log) : bestEpley(log);
  return value == null ? [] : [value];
}

function unitFor(log: ExerciseLog, mode: Mode) {
  if (mode === "weight" || mode === "e1rm") return "кг";
  if (log.loadMode === "time") return "с";
  if (mode === "volume" && sessionVolume(log) > 0) return "кг";
  return "повт.";
}

function metrics(kind: LoadMode, sides: boolean, manual: boolean): [Mode, string][] {
  const items: [Mode, string][] = [];
  if (kind !== "time" && kind !== "bodyweight") items.push(["weight", kind === "assisted" ? "Помощь" : "Вес"]);
  items.push(["reps", kind === "time" ? "Секунды" : "Повторы"], ["volume", kind === "time" ? "Всего" : "Объём"]);
  if (sides) items.push(["sides", "Стороны"]);
  if (!manual && kind !== "time" && kind !== "assisted") items.push(["e1rm", "1ПМ"]);
  return items;
}

export function ChartScreen({ slotId }: { slotId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const found = findSlot(diary.program!, slotId);
  const slot = found?.slot;
  const logs = diary.sessions
    .filter(s => s.status === "done")
    .map(s => ({ at: s.finishedAt ?? s.startedAt, log: s.exercises.find(e => e.slotId === slotId) }))
    .filter((row): row is { at: number; log: ExerciseLog } => !!row.log)
    .sort((a, b) => a.at - b.at);
  const exercise = slot ?? logs.at(-1)?.log;
  const kind = exercise?.loadMode ?? "weight";
  const sides = !!exercise?.unilateral;
  const options = metrics(kind, sides, manualEntry(exercise?.contentKey));
  const [mode, setMode] = useState<Mode>(options[0][0]);
  const points = logs.flatMap(row => {
    const saved = recorded(row.log);
    if (!saved) return [];
    const values = readings(saved, mode);
    return values.length ? [{ at: row.at, values, unit: unitFor(saved, mode) }] : [];
  });
  // Distinct units can occur after adding external load to a bodyweight exercise.
  const unit = points.at(-1)?.unit;
  const comparable = points.filter(p => p.unit === unit);
  const plan = slot && slot.weight != null && kind !== "time" ?
    (kind === "assisted" ? "помощь " : "") + kg(slot.weight) + " · шаг " + kg(slot.increment) :
    slot && slot.sets + " × " + (slot.repsAreMax ? "макс." : formatRepRange(slot));
  const description = {
    weight: kind === "assisted" ? "Наибольший противовес за тренировку" : "Максимальный вес за тренировку",
    volume: unit === "кг" ? "Вес × повторы, суммарно за тренировку" : kind === "time" ? "Суммарное время за тренировку" : "Сумма повторов за тренировку",
    sides: kind === "time" ? "Суммарное время по сторонам" : "Сумма повторов по сторонам",
    reps: sides ? "Минимум за подход по левой стороне" : kind === "time" ? "Самый долгий подход" : "Больше всего повторов за подход",
    e1rm: "Расчётный вес на одно повторение",
  }[mode];
  return (
    <div className="records">
      <TopBar title="Динамика" onBack={nav.pop} />
      <h1 className="session-name">{exercise?.name ?? "Упражнение"}</h1>
      {plan && <p className="hint">По плану · {plan}</p>}
      <p className="hint">Здесь показана вся история, включая разгрузки и изменения заданий. Сопоставимые результаты смотри в разделе «Силовые».</p>
      {logs.some(row => row.log.name !== exercise?.name) && <p className="hint">История включает записи под прежним названием.</p>}
      {found && <button type="button" className="text-btn records-plan" onClick={() => nav.push({
        name: "detail", workoutId: found.workout.id, slotId,
      })}>План и техника<IconChevron width={16} height={16} /></button>}
      <div className="records-metrics" role="group" aria-label="Показатель">
        {options.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>
        ))}
      </div>
      {!!comparable.length ? <>
        <p className="hint">{description}</p>
        <Trend key={mode} points={comparable} label={description} />
        {comparable.length !== points.length && <p className="hint">На графике только записи с той же единицей измерения, что и в последний раз.</p>}
      </> : <p className="empty" role="status">{mode === "e1rm" ?
        "Для расчёта нужен подход с весом и повторами." :
        "График появится после сохранения тренировки с этим упражнением."}</p>}
    </div>
  );
}

type Point = { at: number; values: number[]; unit: string };
function Trend({ points, label }: { points: Point[]; label: string }) {
  const [selected, select] = useState(points.length - 1);
  const current = points[selected] ?? points[points.length - 1];
  const values = points.flatMap(p => p.values);
  const low = Math.min(...values), high = Math.max(...values);
  const start = points[0].at, end = points[points.length - 1].at;
  const x = (at: number) => start === end ? 160 : 8 + (at - start) / (end - start) * 304;
  const y = (v: number) => low === high ? 74 : 134 - (v - low) / (high - low) * 120;
  return (
    <div className="records-trend">
      <div className="records-values" aria-live="polite">
        {current.values.map((v, i) => <strong key={i}>
          {current.values.length > 1 && <small>{i === 0 ? "Левая" : "Правая"}</small>}
          {number(v)} <span>{current.unit}</span>
        </strong>)}
      </div>
      <div className="records-plot">
        <div className="records-axis" aria-hidden="true">{low === high ? <span>{number(low)}</span> :
          <><span>{number(high)}</span><span>{number(low)}</span></>}</div>
        <svg viewBox="0 0 320 148" role="img" aria-label={label + ". Для просмотра значений выберите дату под графиком."} onClick={e => {
          const box = e.currentTarget.getBoundingClientRect();
          const click = 320 * (e.clientX - box.left) / box.width;
          select(points.reduce((best, p, i) => Math.abs(x(p.at) - click) < Math.abs(x(points[best].at) - click) ? i : best, 0));
        }}>
          {[14, 74, 134].map(tick => <line key={tick} x1={8} x2={312} y1={tick} y2={tick} stroke="var(--line)" />)}
          <line x1={x(current.at)} x2={x(current.at)} y1={4} y2={144} stroke="var(--muted)" strokeDasharray="3 4" />
          {current.values.map((_, i) => <g key={i} fill={i ? "var(--text)" : "var(--accent)"}>
            <polyline points={points.map(p => [x(p.at), y(p.values[i])].join(",")).join(" ")} fill="none"
              stroke={i ? "var(--text)" : "var(--accent)"} strokeWidth={2.6} strokeLinejoin="round" strokeDasharray={i ? "6 4" : undefined} />
            {points.map((p, idx) => <circle key={idx} cx={x(p.at)} cy={y(p.values[i])} r={p === current ? 6 : 3}
              stroke="var(--bg)" strokeWidth={1.25} />)}
          </g>)}
        </svg>
        <div className="records-dates"><span>{shortDate.format(start)}</span>{start !== end && <span>{shortDate.format(end)}</span>}</div>
      </div>
      <label className="records-date-list">
        <span>Дата</span>
        <select aria-label="Показать данные за дату" value={selected} onChange={e => select(Number(e.target.value))}>
          {points.map((p, i) => <option key={i} value={i}>{dateTime.format(p.at)}</option>)}
        </select>
      </label>
    </div>
  );
}
