import { Fragment, useId, useState } from "react";
import { OWNERS } from "../anatomy";
import { ANATOMY } from "../anatomy-data";
import { IconClose } from "../icons";
import { MUSCLE_LABELS, type MuscleId, type MuscleMap } from "../types";
import "./card-atlas.css";

type Side = "front" | "back";
type View = "both" | Side;
type Props = { map: MuscleMap; name: string; onExpand?: () => void };

const projections = { both: "Обе стороны", front: "Спереди", back: "Сзади" };
const boxes = { both: "32 25 1380 1344", front: "32 25 664 1344", back: "750 25 664 1344" };
const shades = {
  idle: ["#687473", "#424e4e"],
  primary: ["#a4eee7", "#5abfb9"],
  secondary: ["#5598a0", "#3a747e"],
  dim: ["#3a4343", "#313939"],
};
const labels = {
  ...MUSCLE_LABELS,
  hamstrings: "Задняя поверхность бедра", glutes: "Ягодичные", obliques: "Косые мышцы живота",
  "forearm-flexors": "Сгибатели кисти", "forearm-extensors": "Разгибатели кисти",
};
const label = (id: MuscleId) => labels[id];
const bySide = (id: MuscleId, side: Side) =>
  ANATOMY[side].some(part => OWNERS[part.slug + ":" + side]?.includes(id));

export function CardAtlas({ map, name, onExpand }: Props) {
  const prefix = useId().replace(/[^a-z0-9_-]/gi, "");
  const [view, setView] = useState<View>("both");
  const [focus, setFocus] = useState<MuscleId | null>(null);
  const all = [...map.primary, ...map.secondary];
  if (!all.length) return <p className="ec-atlas-empty">Группы мышц пока не указаны.</p>;

  const sides: Side[] = view === "both" ? ["front", "back"] : [view];
  const description = [
    name, projections[view],
    map.primary.length && "Основная нагрузка — " + map.primary.map(label).join(", "),
    map.secondary.length && "Помогают — " + map.secondary.map(label).join(", "),
    focus && "Выделено — " + label(focus),
  ].filter(Boolean).join(". ");

  function choose(id: MuscleId) {
    if (view !== "both" && !bySide(id, view)) setView(view === "front" ? "back" : "front");
    setFocus(focus === id ? null : id);
  }

  // Some regions represent several muscles. Keep all names accessible in the legend.
  const shared = new Set<string>();
  function figure(side: Side) {
    return <Fragment key={side}>
      <path d={side === "front" ? ANATOMY.frontOutline : ANATOMY.backOutline}
        fill="#333b3b" stroke="#637170" strokeWidth="1.2" />
      {ANATOMY[side].map(({ slug, paths }) => {
        const owners = OWNERS[slug + ":" + side] ?? [];
        const included = all.filter(id => owners.includes(id));
        const active = focus && included.includes(focus) ? focus : included[0];
        const tone = focus && active !== focus ? "dim" : !active ? "idle" :
          map.primary.includes(active) ? "primary" : "secondary";
        if (owners.length > 1 && active && (!focus || active === focus)) {
          shared.add(owners.map(id => label(id).toLowerCase()).join(", "));
        }
        return <g key={slug} data-muscle={active}
          onClick={active ? () => choose(active) : undefined}
          fill={slug === "hair" ? "#303737" : !owners.length ? "#465050" : `url(#${prefix}-${tone})`}
          stroke={tone === "secondary" ? "#85b9bc" : "#141a1a"}
          strokeWidth={tone === "secondary" ? 2.4 : slug === "hair" ? 0 : 2.5}
          strokeLinejoin="round">
          {active && <title>{included.map(label).join(" · ")}</title>}
          {paths.map((d, i) => <path key={i} d={d} />)}
        </g>;
      })}
    </Fragment>;
  }

  function legend(role: keyof MuscleMap, title: string) {
    if (!map[role].length) return null;
    return <div className="ec-atlas-group" role="group" aria-label={title}>
      <div className={"ec-atlas-key ec-atlas-" + role}>{title}</div>
      {map[role].map((id, i) => <Fragment key={id}>
        {i > 0 && <span aria-hidden="true">, </span>}
        <button type="button" aria-pressed={focus === id} onClick={() => choose(id)}>{label(id)}</button>
      </Fragment>)}
    </div>;
  }

  return <section className={"ec-atlas " + (onExpand ? "ec-atlas-inline" : "ec-atlas-full")} aria-label="Работа мышц">
    {onExpand ? <div className="ec-atlas-head">
      <h2>Работа мышц</h2>
      <button type="button" onClick={onExpand} aria-label="Увеличить карту мышц" aria-haspopup="dialog">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" aria-hidden="true">
          <path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5" />
        </svg>
      </button>
    </div> : <div role="group" aria-label="Проекция" className="ec-atlas-toggle">
      {(["both", "front", "back"] as const).map(side =>
        <button type="button" key={side} aria-pressed={view === side}
          onClick={() => { setView(side); setFocus(null); }}>{projections[side]}</button>)}
    </div>}
    <svg className="ec-atlas-figure" role="img" aria-label={description} viewBox={boxes[view]}>
      <defs>
        {Object.entries(shades).map(([tone, [start, end]]) =>
          <linearGradient key={tone} id={prefix + "-" + tone} x2=".22" y2="1">
            <stop stopColor={start} /><stop offset="1" stopColor={end} />
          </linearGradient>)}
      </defs>
      {sides.map(figure)}
    </svg>
    {view === "both" && <div className="ec-atlas-sides" aria-hidden="true"><span>Спереди</span><span>Сзади</span></div>}
    <div className="ec-atlas-legend">
      {legend("primary", "Основная нагрузка")}
      {legend("secondary", "Помогают")}
    </div>
    {focus && <button type="button" className="ec-atlas-reset" onClick={() => setFocus(null)}>
      <IconClose width="16" height="16" />Показать все мышцы</button>}
    {(!onExpand || focus) && shared.size > 0 && <p className="ec-atlas-note">
      {shared.size === 1 ? "Общая зона на схеме" : "Общие зоны на схеме"} · {Array.from(shared).join(" / ")}.
    </p>}
    {!onExpand && <p className="ec-atlas-guide">
      Нажмите на название мышцы, чтобы выделить её. Цвет обозначает роль в упражнении.
      Границы зон условны.
    </p>}
  </section>;
}
