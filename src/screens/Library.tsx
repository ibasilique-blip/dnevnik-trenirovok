import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconChevron } from "../icons";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { mediaFor, techniqueFor } from "../catalog";
import { manualEntry, parseDecimal } from "../logic";
import { MuscleFigure, MuscleLegend, TopBar, muscleTitle } from "../parts";
import { MediaSlot, TechniqueBlock } from "./Detail";
import {
  addTrial, areas, buildIndex, canAdd, emptyFilters, entries, filterIndex, labelMuscles,
  references, validPrescription, type Entry, type Filters,
} from "../directory";

const views = ["Все", "В плане", "На пробу", "С показом"];
const page = 32;
const options = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "ru"));

export function QuickCue({ contentKey }: { contentKey: string }) {
  const entry = references.get(contentKey);
  return <p className="guide-cue">{entry?.cue || "Нет подсказки для этого упражнения."}</p>;
}

export default function LibraryScreen({ workoutId, detail }: { workoutId?: string; detail?: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const [filters, setFilters] = useState(emptyFilters);
  const [limit, setLimit] = useState(page);
  const [expanded, setExpanded] = useState(false);
  const activeFilters = [filters.kind, filters.area, filters.gear].filter(Boolean);
  const position = useRef(0);
  const lastOpened = useRef<string | null>(null);
  const items = useMemo(() => entries(program), [program]);
  const index = useMemo(() => buildIndex(items), [items]);
  const kinds = useMemo(() => options(items.map(i => i.kind)), [items]);
  const equipment = useMemo(() => options(items.map(i => i.gear)), [items]);
  const planned = useMemo(() => new Set(program.workouts.flatMap(w => w.slots.map(s => s.contentKey))), [program]);
  const results = useMemo(() => filterIndex(index, filters, planned), [index, filters, planned]);
  useLayoutEffect(() => {
    window.scrollTo(0, detail ? 0 : position.current);
    const returnTo = lastOpened.current;
    if (!detail && returnTo) {
      const frame = window.requestAnimationFrame(() => {
        document.getElementById(returnTo)?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [detail]);
  function change(part: Partial<Filters>) {
    setFilters(f => ({ ...f, ...part }));
    setLimit(page);
  }
  if (detail) {
    const item = items.find(e => e.id === detail);
    return item ? <Preview item={item} workoutId={workoutId} /> :
      <TopBar title="Нет в каталоге" onBack={nav.pop} />;
  }
  const filtered = Object.keys(filters).some(k => filters[k as keyof Filters] !== emptyFilters[k as keyof Filters]);
  const pick = (key: "area" | "gear" | "kind", title: string, choices: string[]) => (
    <label className={"guide-pick" + (filters[key] ? " selected" : "")}>
      <span>{filters[key] || title}</span>
      <select aria-label={title} value={filters[key]} onChange={e => change({ [key]: e.target.value })}>
        <option value="">Все · {title.toLowerCase()}</option>
        {choices.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
    </label>
  );
  return (
    <section className="guide">
      {workoutId && <TopBar title={program.workouts.find(w => w.id === workoutId)?.name || "Программа"} onBack={nav.pop} />}
      <h1 className="display">Каталог</h1>
      <div className="guide-search">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/>
        </svg>
        <input type="search" className="field" aria-label="Поиск упражнений" placeholder="Упражнение или мышца"
          autoComplete="off" value={filters.query} onChange={e => change({ query: e.target.value })} />
      </div>
      <div className="guide-tabs" role="group" aria-label="Подборки упражнений">
        {views.map(v => <button type="button" key={v} aria-pressed={filters.view === v}
          onClick={() => change({ view: v })}>{v}</button>)}
      </div>
      <div className="guide-summary">
        <button type="button" className="guide-filter" aria-expanded={expanded} aria-controls="guide-filters"
          onClick={() => setExpanded(value => !value)}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>
          </svg>
          {expanded ? "Скрыть фильтры" : "Фильтры"}{activeFilters.length ? " · " + activeFilters.length : ""}
        </button>
        {filtered && <button type="button" className="guide-reset" onClick={() => change(emptyFilters)}>Сбросить</button>}
        <span className="guide-found" role="status">{filtered ? "Найдено " + results.length : "Всего " + items.length}</span>
      </div>
      <div className="guide-controls" hidden={!expanded} id="guide-filters">
        {pick("kind", "Раздел", kinds)}{pick("area", "Мышцы", Object.keys(areas))}{pick("gear", "Инвентарь", equipment)}
      </div>
      {!expanded && activeFilters.length > 0 && <button type="button" className="guide-selection"
        onClick={() => setExpanded(true)}>{activeFilters.join(" · ")}<IconChevron width={18} height={18} /></button>}
      {!results.length && <p className="empty">Совпадений нет. Попробуйте убрать фильтр или сократить запрос.</p>}
      {results.slice(0, limit).map(item => (
        <button key={item.id} id={"exercise-" + item.id} type="button" className="row-btn guide-row" onClick={event => {
          lastOpened.current = event.currentTarget.id;
          position.current = window.scrollY;
          nav.push({ name: "libraryDetail", libraryId: item.id, workoutId });
        }}>
          <span><strong>{item.name}</strong>
            <small>{planned.has(item.contentKey) && filters.view !== "В плане" && <span className="guide-planned">В плане · </span>}
              {[labelMuscles(item), item.gear, item.sides && "по сторонам"].filter(Boolean).join(" · ")}</small>
          </span>
          <IconChevron width={18} height={18} />
        </button>
      ))}
      {results.length > limit && <button type="button" className="btn-ghost guide-more"
        onClick={() => setLimit(limit + page)}>Показать ещё {Math.min(page, results.length - limit)}</button>}
    </section>
  );
}

function Preview({ item, workoutId }: { item: Entry; workoutId?: string }) {
  const nav = useNav();
  const { program, active } = useDiary();
  const [adding, setAdding] = useState(false);
  const technique = techniqueFor(item.contentKey);
  const where = program!.workouts.filter(w => w.slots.some(s => s.contentKey === item.contentKey));
  const available = program!.workouts.filter(w => canAdd(program!, w.id, item, active?.workoutId));
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [adding]);
  if (adding) return <Add item={item} workoutId={workoutId} cancel={() => setAdding(false)} />;
  const mode = { time: "Секунды", weight: "Вес и повторы", bodyweight: "Повторы", assisted: "Противовес" }[item.mode];
  return <section>
    <TopBar title="Каталог" onBack={nav.pop} />
    <MediaSlot media={mediaFor(item.contentKey)} />
    <p className="guide-meta">{item.kind} · {item.gear}</p>
    <h1 className="session-name">{item.name}</h1>
    <p className="meta">{mode}{item.sides && " · каждая сторона отдельно"}</p>
    {!!where.length && <p className="guide-in">В плане · {where.map(w => w.name).join(", ")}</p>}
    {item.cue && <p className="guide-cue">{item.cue}</p>}
    {technique && <details className="fold"><summary>Техника</summary>
      <div className="body"><TechniqueBlock technique={technique} /></div></details>}
    {item.preset?.suggestion && <p className="hint">{item.preset.suggestion}</p>}
    <div className="map-full">
      <MuscleFigure map={item.map} title={muscleTitle(item.name, item.map)} />
      <MuscleLegend map={item.map} />
    </div>
    {manualEntry(item.contentKey) && <p className="hint">Объём задаётся вручную, без оценки запаса повторов и автоматической прибавки.</p>}
    <div className="dock">
      {available.length ? <button type="button" className="btn-primary" onClick={() => setAdding(true)}>Добавить в тренировку</button>
        : <button type="button" className="btn-ghost guide-more" onClick={nav.pop}>Вернуться в каталог</button>}
    </div>
  </section>;
}

function Add({ item, workoutId, cancel }: { item: Entry; workoutId?: string; cancel: () => void }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const activeId = diary.active?.workoutId;
  const [target, choose] = useState(workoutId && canAdd(program, workoutId, item, activeId) ? workoutId : "");
  const seed = item.preset;
  const time = item.mode === "time";
  const weighted = item.mode === "weight" || item.mode === "assisted";
  const [sets, setSets] = useState(String(seed?.sets ?? 1));
  const [from, setFrom] = useState(seed && !seed.repsAreMax ? String(seed.repMin) : "");
  const [to, setTo] = useState(seed && !seed.repsAreMax ? String(seed.repMax) : "");
  const [maxOnly, setMaxOnly] = useState(!!seed?.repsAreMax);
  const [kg, setKg] = useState("");
  const [increment, setIncrement] = useState(String(seed?.increment ?? (item.gear === "Гантели" ? 1 : 2.5)).replace(".", ","));
  const [showError, setShowError] = useState(false);
  const p = { sets: Number(sets), min: Number(from), max: Number(to || from), weight: parseDecimal(kg),
    increment: parseDecimal(increment) ?? 0, maxOnly };
  const valid = validPrescription(p) && (!kg.trim() || p.weight !== null) && canAdd(program, target, item, activeId);
  function field(label: string, value: string, set: (s: string) => void, placeholder = "", decimal = false) {
    return <label><span className="lbl">{label}</span><input inputMode={decimal ? "decimal" : "numeric"} className="field"
      placeholder={placeholder} value={value} onChange={e => {
        if ((decimal ? /^\d*(?:[.,]\d{0,3})?$/ : /^\d*$/).test(e.target.value)) set(e.target.value);
      }} /></label>;
  }
  return <section className="guide-add">
    <TopBar title="На пробу" onBack={cancel} />
    <h1 className="session-name">{item.name}</h1>
    <label className="lbl" htmlFor="guide-workout">Тренировка</label>
    <select className="field" id="guide-workout" value={target} onChange={e => choose(e.target.value)}>
      <option value="">Выберите тренировку</option>
      {program.workouts.map(w => {
        const reason = activeId === w.id ? "идёт сейчас" : !canAdd(program, w.id, item) ? "уже добавлено" : "";
        return <option key={w.id} value={w.id} disabled={!!reason}>{w.name}{reason && " · " + reason}</option>;
      })}
    </select>
    {field("Подходы", sets, setSets)}
    {!maxOnly && <div className="pair">
      {field(time ? "Секунды" : "Повторы", from, setFrom)}
      {field("Верхняя граница", to, setTo, from || "Необязательно")}
    </div>}
    {seed?.repsAreMax && <label className="check"><input type="checkbox" checked={maxOnly}
      onChange={() => setMaxOnly(!maxOnly)} />До максимума</label>}
    {weighted && <div className="pair">
      {field(item.mode === "assisted" ? "Помощь, кг" : "Вес, кг", kg, setKg, "В зале", true)}
      {field("Шаг, кг", increment, setIncrement, "", true)}
    </div>}
    {item.sides && <p className="hint">Левая и правая стороны записываются отдельно.</p>}
    <p className="hint">Упражнение появится в конце выбранной тренировки. Его можно оставить или убрать после пробы.</p>
    {showError && !valid && <p role="alert" className="error">Проверьте тренировку, число подходов (1–50), диапазон и шаг веса.</p>}
    <div className="dock"><button type="button" className="btn-primary" onClick={() => {
      if (!valid) { setShowError(true); return; }
      const newId = crypto.randomUUID();
      diary.patchProgram(current => addTrial(current, target, item, p, newId, activeId));
      nav.go({ name: "workout", workoutId: target });
      window.scrollTo(0, 0);
    }}>Добавить на пробу</button></div>
  </section>;
}
