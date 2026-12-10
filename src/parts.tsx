import { useEffect, useId, useState, type ReactNode } from "react";
import type { CoachTag, ExerciseLog, ExerciseSlot, LoadMode, MuscleId, MuscleMap } from "./types";
import { MUSCLE_LABELS } from "./types";
import { AnatomyMap } from "./anatomy";
import { formatNum, formatRepRange, parseDecimal, slotLabel, tagLabel } from "./logic";
import { IconCheck, IconChevron, IconUp } from "./icons";

export function formatWhen(ts: number): string {
  return new Date(ts).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Tag({ tag }: { tag: CoachTag | null }) {
  if (!tag) return null;
  return (
    <span className={`tag tag-${tag}`}>
      {tag === "increase" ? <IconUp width="14" height="14" /> : <IconCheck width="14" height="14" />}
      {tagLabel(tag)}
    </span>
  );
}

export function DecimalInput({
  value,
  onValue,
  label,
  big = false,
}: {
  value: number | null;
  onValue: (n: number | null) => void;
  label: string;
  big?: boolean;
}) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value == null ? "" : String(value));
  }, [value, focused]);
  return (
    <input
      className={big ? "field field-lg" : "field"}
      aria-label={label}
      inputMode="decimal"
      enterKeyHint="done"
      value={text}
      placeholder="—"
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const n = parseDecimal(text);
        setText(n == null ? "" : String(n));
        onValue(n);
      }}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (next.trim() === "") onValue(null);
        else {
          const n = parseDecimal(next);
          if (n != null) onValue(n);
        }
      }}
    />
  );
}

export function RirPicker({ value, onChange }: { value: number | null; onChange: (n: number) => void }) {
  return (
    <div className="rir" role="group" aria-label="Запас повторов">
      {[0, 1, 2, 3, 4].map((n) => (
        <button key={n} type="button" className={value === n ? "on" : ""} aria-pressed={value === n} onClick={() => onChange(n)}>
          {n === 4 ? "4+" : n}
        </button>
      ))}
    </div>
  );
}

export function weightCaption(mode: LoadMode): string {
  if (mode === "assisted") return "Помощь";
  if (mode === "bodyweight") return "Вес";
  if (mode === "time") return "Вес";
  return "Вес";
}

export function PlanBoxes({ slot }: { slot: Pick<ExerciseSlot, "sets" | "weight" | "weightNote" | "repMin" | "repMax" | "repsAreMax" | "loadMode"> }) {
  const reps = formatRepRange(slot);
  const weight =
    slot.loadMode === "bodyweight" && slot.weight == null
      ? "свой"
      : slot.loadMode === "time"
        ? "—"
        : formatNum(slot.weight);
  const count = Math.max(1, slot.sets);
  return (
    <div className="plan" style={{ gridTemplateColumns: `auto repeat(${count}, minmax(0, 1fr))` }}>
      <span className="plan-k">{slot.loadMode === "assisted" ? "Помощь" : "Вес"}</span>
      {Array.from({ length: count }, (_, i) => (
        <span className="plan-v" key={`w${i}`}>
          {weight}
        </span>
      ))}
      <span className="plan-k">{slot.loadMode === "time" ? "Сек" : "Повт"}</span>
      {Array.from({ length: count }, (_, i) => (
        <span className="plan-v" key={`r${i}`}>
          {reps}
        </span>
      ))}
      {slot.weightNote ? <span className="plan-note">{slot.weightNote}</span> : null}
    </div>
  );
}

export function MuscleLegend({ map }: { map: MuscleMap }) {
  const primary = map.primary.map((id) => MUSCLE_LABELS[id]).join(", ") || "не выбраны";
  const secondary = map.secondary.map((id) => MUSCLE_LABELS[id]).join(", ") || "нет";
  return (
    <div className="legend">
      <p>
        <i className="swatch pri" /> Основные: {primary}
      </p>
      <p>
        <i className="swatch sec" /> Дополнительно: {secondary}
      </p>
    </div>
  );
}

export function MuscleFigure({
  map,
  title,
  labelled = true,
}: {
  map: MuscleMap;
  title: string;
  labelled?: boolean;
}) {
  return <AnatomyMap primary={map.primary} secondary={map.secondary} labelled={labelled} title={title} />;
}

export function muscleTitle(name: string, map: MuscleMap): string {
  const main = map.primary.map((id) => MUSCLE_LABELS[id]).join(", ");
  const extra = map.secondary.map((id) => MUSCLE_LABELS[id]).join(", ");
  return extra ? `${name}. Основные: ${main}. Дополнительно: ${extra}.` : `${name}. Основные: ${main}.`;
}

export function LineChart({
  series,
  caption,
}: {
  series: { id: string; name: string; color: string; points: { x: number; y: number }[] }[];
  caption?: string;
}) {
  const grad = useId();
  const all = series.flatMap((s) => s.points);
  if (!all.length) return <p className="empty">Пока нет точек. Запишите тренировку — график появится здесь.</p>;
  const w = 360;
  const h = 210;
  const pad = { l: 40, r: 14, t: 16, b: 28 };
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  } else {
    const padY = (maxY - minY) * 0.12;
    minY -= padY;
    maxY += padY;
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const X = (x: number) => {
    if (maxX === minX) return (pad.l + (w - pad.r)) / 2;
    return pad.l + ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r);
  };
  const Y = (y: number) => pad.t + (1 - (y - minY) / (maxY - minY)) * (h - pad.t - pad.b);
  const ticks = [maxY, (maxY + minY) / 2, minY];
  const [active, setActive] = useState<number | null>(all.length === 1 ? 0 : all.length - 1);
  const pointAt = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * w;
    let best = 0;
    let dist = Infinity;
    all.forEach((p, i) => {
      const d = Math.abs(X(p.x) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setActive(best);
  };

  return (
    <div className="chart-wrap">
      <svg
        className="chart"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={caption ?? "График"}
        onPointerDown={(e) => pointAt(e.clientX, e.currentTarget)}
      >
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff5a1f" stopOpacity="0.28" />
            <stop offset="1" stopColor="#ff5a1f" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={w - pad.r} y1={Y(tick)} y2={Y(tick)} stroke="#2e2e34" />
            <text x={pad.l - 6} y={Y(tick) + 4} textAnchor="end" fill="#b7b7c2" fontSize="11">
              {formatNum(Math.round(tick * 10) / 10)}
            </text>
          </g>
        ))}
        {series.map((serie) => {
          if (serie.points.length === 0) return null;
          const d = serie.points.map((p, i) => `${i === 0 ? "M" : "L"} ${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(" ");
          const area =
            serie.points.length > 1
              ? `${d} L ${X(serie.points[serie.points.length - 1].x).toFixed(1)} ${h - pad.b} L ${X(serie.points[0].x).toFixed(1)} ${h - pad.b} Z`
              : "";
          return (
            <g key={serie.id}>
              {area && series.length === 1 ? <path d={area} fill={`url(#${grad})`} stroke="none" /> : null}
              <path d={d} fill="none" stroke={serie.color} strokeWidth="2.5" />
              {serie.points.map((p) => (
                <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r="3.5" fill={serie.color} />
              ))}
            </g>
          );
        })}
        <text x={X(minX)} y={h - 8} fill="#b7b7c2" fontSize="11">
          {new Date(minX).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}
        </text>
        {maxX !== minX && (
          <text x={X(maxX)} y={h - 8} textAnchor="end" fill="#b7b7c2" fontSize="11">
            {new Date(maxX).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}
          </text>
        )}
      </svg>
      <div className="chart-key">
        {series.map((s) => (
          <span key={s.id}>
            <i style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
      {active != null && all[active] && (
        <p className="chart-readout">
          {new Date(all[active].x).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })} · {formatNum(all[active].y)}
        </p>
      )}
      {caption ? <p className="hint">{caption}</p> : null}
    </div>
  );
}

export function lastLine(log: ExerciseLog | null): string {
  if (!log) return "";
  const bits = log.sets
    .map((set) => {
      if (log.unilateral) {
        if (set.left.reps == null && set.right.reps == null) return null;
        return `${set.left.reps ?? "–"}/${set.right.reps ?? "–"}`;
      }
      return set.reps == null ? null : String(set.reps);
    })
    .filter(Boolean);
  if (!bits.length) return "";
  return `Прошлый раз: ${bits.join(", ")}`;
}

export function OpenRow({ title, meta, onClick }: { title: string; meta?: string; onClick: () => void }) {
  return (
    <button type="button" className="row-btn" onClick={onClick}>
      <span>
        <strong>{title}</strong>
        {meta ? <small>{meta}</small> : null}
      </span>
      <IconChevron />
    </button>
  );
}

export function muscleCycle(current: MuscleMap, id: MuscleId): MuscleMap {
  const primary = current.primary.filter((m) => m !== id);
  const secondary = current.secondary.filter((m) => m !== id);
  if (current.primary.includes(id)) return { primary, secondary: [...secondary, id] };
  if (current.secondary.includes(id)) return { primary, secondary };
  return { primary: [...primary, id], secondary };
}

export function TopBar({ title, onBack, action }: { title: string; onBack?: () => void; action?: ReactNode }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Назад">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5 L8 12 L15 19" />
          </svg>
        </button>
      ) : (
        <span />
      )}
      <h1>{title}</h1>
      {action ?? <span />}
    </header>
  );
}

export function slotIndexLabel(slot: { group: string; letter: string }): string {
  return slotLabel(slot);
}
