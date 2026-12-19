import { useEffect, useState, type ReactNode } from "react";
import type { CoachTag, ExerciseLog, ExerciseSlot, LoadMode, MuscleId, MuscleMap } from "./types";
import { MUSCLE_LABELS } from "./types";
import { AnatomyMap } from "./anatomy";
import { formatNum, formatRepRange, parseDecimal, slotLabel, tagLabel } from "./logic";
import { IconChevron } from "./icons";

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
  return <span className="word">{tagLabel(tag)}</span>;
}

export function DecimalInput({
  id,
  value,
  onValue,
  label,
  big = false,
}: {
  id?: string;
  value: number | null;
  onValue: (n: number | null) => void;
  label: string;
  big?: boolean;
}) {
  const [text, setText] = useState(value == null ? "" : String(value).replace(".",","));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value == null ? "" : String(value).replace(".",","));
  }, [value, focused]);
  return (
    <input
      id={id}
      className={big ? "field field-lg" : "field"}
      aria-label={label}
      inputMode="decimal"
      enterKeyHint="done"
      value={text}
      placeholder="—"
      onFocus={e => {setFocused(true); e.currentTarget.select()}}
      onKeyDown={e => {if (e.key === "Enter") e.currentTarget.blur()}}
      onBlur={() => {
        setFocused(false);
        const n = parseDecimal(text);
        setText(n == null ? "" : String(n).replace(".",","));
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

export function RirPicker({ value, onChange, label = "Запас повторов" }: { value: number | null; onChange: (n: number) => void; label?: string }) {
  return (
    <div className="rir" role="group" aria-label={label}>
      {[0, 1, 2, 3, 4].map((n) => (
        <button key={n} type="button" aria-label={label + (n === 4 ? " 4 или больше" : " " + n)} className={value === n ? "on" : ""} aria-pressed={value === n} onClick={() => onChange(n)}>
          <span>{n === 4 ? "4+" : n}</span>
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
