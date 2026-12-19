import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { IconChevron, IconClose, IconLift } from "../icons";
import type { LoadEntry, SportKind, SquashEvent } from "../types";
import { DEFAULT_MATCH_MINUTES, isDayKey, matchStats } from "../load-data";
import { localDay, noon, sportNames, units, type LoadRow } from "../load-week";

export type LoadActions = {
  saveLoad: (entry: LoadEntry) => void;
  deleteLoad: (kind: LoadEntry["kind"], id: string) => void;
};

export const sports: SportKind[] = ["squash", "step", "flexibility"];
const preset: Record<SportKind, number> = { squash:60, step:50, flexibility:30 };
const effortLabels = ["", "Очень легко", "Легко", "Умеренно", "С усилием", "Тяжело",
  "Тяжело", "Очень тяжело", "Очень тяжело", "Почти предел", "Максимум"];

export function SportIcon({ kind }: { kind: LoadEntry["kind"] }) {
  if (kind === "gym") return <IconLift/>;
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "squash" ? <>
      <ellipse cx="15.5" cy="8.5" rx="5.2" ry="7.3" transform="rotate(43 15.5 8.5)" />
      <path d="M9.2 10.5 7 17l6.8-2.3M7 17l-4 4" /><circle cx="17.8" cy="19.1" r="1.7"/>
    </> : kind === "step" ? <>
      <rect x="2" y="15" width="20" height="3.5" rx="1.4"/>
      <path d="M4 18.5V21h4v-2.5m8 0V21h4v-2.5M7 3v5l-1 2v2h12v-1.3c0-.9-.7-1.4-1.8-1.6L13 8l-2-2V3M7 7h4" />
    </> : <>
      <circle cx="12" cy="5" r="2.2"/><path d="M3 6q9 9 18 0M12 11v4m-9 5 9-5 9 5"/>
    </>}
  </svg>;
}

export function LoadSheet({ title, close, children }: {
  title: string; close: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="chooser load-sheet" ref={ref} aria-labelledby="load-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <div>
      <div className="plan-top">
        <h2 id="load-title">{title}</h2>
        <button className="icon-btn" type="button" aria-label="Закрыть" onClick={close}><IconClose/></button>
      </div>
      {children}
    </div>
  </dialog>;
}

type SquashFormat = "training" | SquashEvent["format"];
const formats = { training:"Тренировка", tournament:"Турнир", club:"Клубный день" };
const choices = Object.keys(formats) as SquashFormat[];
export function matchText(n: number) {
  const last = n % 10;
  return n + " " + (n % 100 >= 11 && n % 100 <= 14 ? "матчей" :
    last === 1 ? "матч" : last >= 2 && last <= 4 ? "матча" : "матчей");
}

function activityName(row: LoadRow) {
  return row.event ? "Сквош · " + (row.event.format === "club" ? "клубный день" : "турнир") :
    row.kind === "step" ? "Степ-аэробика" : sportNames[row.kind];
}

// Keep blank estimates distinguishable from a recorded 20-minute match.
// A shorter count omits trailing times from the calculation and saved data.
function matchDraft(format: SquashFormat, count: string, times: string[]) {
  const size = Number(count);
  if (!/^\d+$/.test(count) || size < 1 || size > 1440 || format === "training") {
    return { error:"Проверь число матчей. Введи целое число больше нуля.", count:0 };
  }
  const values = Array.from({ length:size }, (_, i) => times[i] ?? "");
  const invalid = values.findIndex(v => v !== "" && (!/^\d+$/.test(v) || +v < 1 || +v > 1440));
  if (invalid >= 0) return { error:"Матч " + (invalid + 1) + ". Укажи целые минуты или оставь поле пустым.", count:size };
  const event: SquashEvent = { format, durations:values.map(v => v === "" ? null : Number(v)) };
  const stats = matchStats(event);
  if (stats.minutes > 1440) return { error:"В сумме получилось больше суток. Проверь число матчей и время.", count:size };
  return { error:"", count:size, event, stats };
}

function MatchFields({ draft, count, setCount, times, setTime }: {
  draft: ReturnType<typeof matchDraft>; count: string; setCount: (value: string) => void;
  times: string[]; setTime: (index: number, value: string) => void;
}) {
  const { stats } = draft;
  return <div className="match-entry">
    <div className="match-count">
      <label htmlFor="load-count">Сыграно матчей
        <small aria-live="polite">{stats ? (stats.estimated ? "≈ " : "") + stats.minutes + " мин игры" : "Проверь ввод"}</small>
      </label>
      <div>
        <button className="btn-tiny" type="button" aria-label="Убрать матч" disabled={draft.count <= 1}
          onClick={() => setCount(String(draft.count - 1))}>−</button>
        <input id="load-count" className="field" inputMode="numeric" aria-label="Количество матчей" value={count}
          autoComplete="off" onFocus={e => e.target.select()} onChange={e => setCount(e.target.value)}/>
        <button className="btn-tiny" type="button" aria-label="Добавить матч" disabled={draft.count >= 1440}
          onClick={() => setCount(String(draft.count + 1))}>+</button>
      </div>
    </div>
    <details className="fold match-times">
      <summary>Уточнить время матчей</summary>
      <div className="match-grid">
        {Array.from({ length:draft.count }, (_, i) =>
          <label key={i}>Матч {i+1}, мин
            <input className="field" inputMode="numeric" aria-label={"Матч " + (i+1) + ", минут"}
              autoComplete="off" placeholder={String(DEFAULT_MATCH_MINUTES)} value={times[i] ?? ""}
              onFocus={e => e.target.select()} onChange={e => setTime(i, e.target.value)}/>
          </label>)}
      </div>
    </details>
    <small>{stats?.estimated === 0 ? "Паузы между матчами не входят в расчёт." :
      stats && stats.estimated < stats.count
        ? "Время указано для " + (stats.count - stats.estimated) + " из " + stats.count + ". За каждый пропуск берём " + DEFAULT_MATCH_MINUTES + " мин."
        : "Если время не указано, берём " + DEFAULT_MATCH_MINUTES + " мин за матч."}</small>
  </div>;
}

export function LoadEditor({ row, asOf, initialDay, initialKind = "squash", close, saveLoad, deleteLoad }: LoadActions & {
  row?: LoadRow; asOf?: string; initialDay: string; initialKind?: SportKind; close: (savedDate?: string) => void;
}) {
  const [kind, setKind] = useState<LoadEntry["kind"]>(row?.kind ?? initialKind);
  const [date, setDate] = useState(row?.date ?? initialDay);
  const [minutes, setMinutes] = useState(row && !row.event ? String(row.minutes ?? "") : String(preset[initialKind]));
  const [format, setFormat] = useState<SquashFormat>(row?.event?.format ?? "training");
  const [count, setCount] = useState(String(row?.event?.durations.length ?? 1));
  const [times, setTimes] = useState<string[]>(() => row?.event?.durations.map(n => String(n ?? "")) ?? []);
  const draft = kind === "squash" && format !== "training" ? matchDraft(format, count, times) : null;
  const [touched, setTouched] = useState(false);
  const [effort, setEffort] = useState(row?.rpe ?? 0);
  const [note, setNote] = useState(row?.note ?? "");
  const [removing, setRemoving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const gym = kind === "gym";
  const today = asOf ?? localDay();
  const amount = draft ? draft.stats?.minutes ?? 0 : Number(minutes);
  const dayOK = isDayKey(date) && date <= today;
  const validTime = /^\d+$/.test(minutes) && amount > 0 && amount <= 1440;
  const timeError = draft ? draft.error : validTime ? "" : "Укажи от 1 до 1440 минут целым числом.";
  const error = !dayOK ? "Выбери дату не позже сегодняшней." : timeError ||
    (!effort ? draft ? "Выбери усилие за все матчи." : "Выбери усилие за всё занятие." : "");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (error || removing) { setAttempted(true); return; }
    if (kind === "gym") {
      if (!row) return;
      saveLoad({ kind, id:row.id, minutes:amount, rpe:effort });
    } else {
      const id = row?.id ?? (crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-"));
      saveLoad({ id, kind, date, minutes:amount, rpe:effort, ...(draft?.event ? { event:draft.event } : {}),
        ...(note.trim() ? { note:note.trim() } : {}) });
    }
    close(date);
  }
  function duration(value: string) {
    setTouched(true);
    setMinutes(value);
  }
  if (removing && row) {
    return <LoadSheet key="confirm" title={gym ? "Убрать оценку?" : "Удалить занятие?"} close={() => setRemoving(false)}>
      <p className="hint">{gym ? "Тренировка и все подходы останутся в истории." :
        "Запись «" + activityName(row) + "» за " + dateLabel(row.date) + " (" + (row.event?.durations.includes(null) ? "≈ " : "") + row.minutes + " мин) исчезнет из истории и сводки."}</p>
      <div className="load-confirm">
        <button type="button" className="btn-ghost" onClick={() => setRemoving(false)}>Отмена</button>
        <button type="button" className="btn-danger" onClick={() => { deleteLoad(row.kind, row.id); close(); }}>
          {gym ? "Убрать" : "Удалить"}
        </button>
      </div>
    </LoadSheet>;
  }
  return <LoadSheet title={gym ? "Нагрузка в зале" : row ? "Изменить занятие" : "Добавить занятие"} close={() => close()}>
    <form className="load-form" noValidate onSubmit={submit}>
      {gym ? <p className="meta">{row?.workoutName} · {dateLabel(date)}</p> : <>
        <div role="group" aria-label="Вид занятия" className="load-options load-sports">
          {sports.map(type => <button type="button" key={type} aria-pressed={kind === type}
            onClick={() => {
              setKind(type);
              if (kind !== type && !touched) {
                setMinutes(row?.kind === type && !row.event ? String(row.minutes) : String(preset[type]));
              }
            }}>
            <SportIcon kind={type}/>{sportNames[type]}
          </button>)}
        </div>
        {kind === "squash" && <div className="load-options squash-formats" role="group" aria-label="Формат сквоша">
          {choices.map(value => <button key={value} type="button" aria-pressed={format === value}
            onClick={() => setFormat(value)}>{formats[value]}</button>)}
        </div>}
        {kind === "step" && <p className="load-step-hint">Групповая степ-аэробика на платформе</p>}
        <label className="load-date"><span>{date === today ? "Сегодня" : "Дата"}</span>
          <input aria-label="Дата" className="field" type="date" max={today} value={date}
            onChange={event => setDate(event.target.value)}/>
        </label>
      </>}
      {draft ? <MatchFields draft={draft} count={count} setCount={setCount} times={times}
        setTime={(i, value) => setTimes(old => { const next = old.slice(); next[i] = value; return next; })}/>
        : <div>
        <label className="load-duration" htmlFor="load-min"><span>Длительность, мин</span>
          <input id="load-min" className="field" inputMode="numeric" aria-label="Минуты" value={minutes}
            autoComplete="off" placeholder="—" onFocus={event => event.target.select()}
            onChange={event => duration(event.target.value)}/>
        </label>
        <div className="load-options load-preset" role="group" aria-label="Быстрый выбор длительности">
          {[30,50,60,90,120].map(n => <button type="button" key={n} aria-pressed={amount === n}
            onClick={() => duration(String(n))}>{n}</button>)}
        </div>
      </div>}
      <div>
        <div className="load-label"><span id="load-effort">{draft ? "Усилие за все матчи" : "Усилие за всё занятие"}</span>
          <span aria-live="polite">{effortLabels[effort] || "1–10"}</span></div>
        <div className="load-options load-effort" role="group" aria-labelledby="load-effort">
          {Array.from({ length:10 }, (_, i) => i + 1).map(n =>
            <button type="button" key={n} aria-pressed={effort === n} aria-label={"Усилие " + n + " из 10"}
              onClick={() => setEffort(n)}>{n}</button>)}
        </div>
        <small>1 — легко · 5 — тяжело · 10 — максимум</small>
      </div>
      {gym ? <small>Поправь время, если таймер шёл дольше. Оценка не повлияет на веса и подходы.</small> :
        <details className="fold" open={row?.note ? true : undefined}>
          <summary>Заметка</summary>
          <textarea aria-label="Заметка" className="area" placeholder="Что запомнилось?" value={note}
            onChange={event => setNote(event.target.value)} />
        </details>}
      {error && (attempted || !!draft?.error) && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn-primary" aria-label="Сохранить">Сохранить
        {!error && <span>· {draft?.stats?.estimated ? "≈ " : ""}{pointsLabel(amount * effort)} ед.</span>}
      </button>
      {row?.rpe != null && <button type="button" className="text-btn danger" onClick={() => setRemoving(true)}>
        {gym ? "Убрать оценку" : "Удалить занятие"}
      </button>}
    </form>
  </LoadSheet>;
}

export const dateLabel = (day: string) => noon(day).toLocaleDateString("ru-RU", { day:"numeric", month:"long" });
export const pointsLabel = (points: number) => String(points).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");

export function useToday() {
  const [today, setToday] = useState(localDay());
  useEffect(() => {
    const sync = () => setToday(localDay());
    const timer = window.setInterval(sync, 60000);
    document.addEventListener("visibilitychange", sync);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", sync); };
  }, []);
  return today;
}

export function RowButton({ row, open }: { row: LoadRow; open: () => void }) {
  const score = units(row);
  const info = row.event && matchStats(row.event);
  const approx = info?.estimated ? "≈ " : "";
  const workout = row.workoutName?.replace(/^Тренировка (\d+)$/, "№ $1");
  return <button type="button" className="row-btn load-row" onClick={open}>
    <span className="load-row-date">{noon(row.date).toLocaleDateString("ru-RU", { weekday:"short" })}<b>{noon(row.date).getDate()}</b></span>
    <SportIcon kind={row.kind}/>
    <span className="load-row-main">
      <strong>{activityName(row)}{row.kind === "gym" && workout && " · " + workout}</strong>
      {info && <small>{matchText(info.count)} · {approx}{row.minutes} мин игры</small>}
      <small>{!info && (row.minutes ? row.minutes + " мин" : "Уточни время")}
        {row.rpe != null && (info ? "Усилие " : " · усилие ") + row.rpe + "/10"}</small>
      {row.note && <small className="load-note">{row.note}</small>}
    </span>
    {score == null ? <span className="load-rate">Оценить</span> :
      <span className="num">{approx}{pointsLabel(score)}</span>}
    <IconChevron width={16} height={16}/>
  </button>;
}
