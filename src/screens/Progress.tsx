import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { ExerciseLog, Session } from "../types";
import { bestEpley, findSlot, formatNum, sessionVolume, sideTotals, tagLabel, topSetWeight } from "../logic";
import { LineChart, TopBar } from "../parts";

type Mode = "weight" | "e1rm" | "volume" | "reps" | "sides";

export function ProgressScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const known = new Set(program.workouts.flatMap((w) => w.slots.map((s) => s.id)));
  const orphans = new Map<string, string>();
  for (const session of diary.sessions) {
    for (const log of session.exercises) {
      if (!known.has(log.slotId)) orphans.set(log.slotId, log.name);
    }
  }
  return (
    <div>
      <h1 className="display">Прогресс</h1>
      <p className="meta">Вес верхнего подхода, оценка 1ПМ и объём. Одно движение в разных тренировках считается отдельно.</p>
      {program.workouts.map((workout) => (
        <section key={workout.id}>
          <h2 className="section-title">{workout.name}</h2>
          {workout.slots.map((slot) => {
            const last = lastLog(diary.sessions, slot.id);
            const top = last ? topSetWeight(last) : null;
            return (
              <button key={slot.id} type="button" className="row-btn" onClick={() => nav.push({ name: "chart", slotId: slot.id })}>
                <span>
                  <strong>{slot.name}</strong>
                  <small>
                    {top != null ? `${slot.loadMode === "assisted" ? "помощь " : ""}${formatNum(top)} кг` : "ещё нет записи"}
                    {slot.coachTag ? ` · ${tagLabel(slot.coachTag)}` : ""}
                    {slot.unilateral ? " · левая/правая" : ""}
                  </small>
                </span>
              </button>
            );
          })}
        </section>
      ))}
      {orphans.size > 0 && (
        <section>
          <h2 className="section-title">Вне программы</h2>
          {[...orphans].map(([id, name]) => (
            <button key={id} type="button" className="row-btn" onClick={() => nav.push({ name: "chart", slotId: id })}>
              <span>
                <strong>{name}</strong>
                <small>История осталась после удаления</small>
              </span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}

export function ChartScreen({ slotId }: { slotId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const found = findSlot(diary.program!, slotId);
  const logs = diary.sessions
    .filter((s) => s.status === "done")
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
    .map((s) => ({ at: s.finishedAt ?? s.startedAt, log: s.exercises.find((e) => e.slotId === slotId) }))
    .filter((row): row is { at: number; log: ExerciseLog } => !!row.log);
  const name = found?.slot.name ?? logs[0]?.log.name ?? "Упражнение";
  const mode0 = found?.slot.loadMode ?? logs[0]?.log.loadMode ?? "weight";
  const unilateral = found?.slot.unilateral ?? logs[0]?.log.unilateral ?? false;
  const [mode, setMode] = useState<Mode>(mode0 === "time" ? "reps" : mode0 === "bodyweight" ? "reps" : "weight");
  const points = (pick: (log: ExerciseLog) => number | null) =>
    logs.flatMap((row) => {
      const y = pick(row.log);
      return y == null ? [] : [{ x: row.at, y }];
    });

  const series =
    mode === "sides"
      ? [
          { id: "l", name: "Левая", color: "#ff5a1f", points: points((log) => sideTotals(log)?.left ?? null) },
          { id: "r", name: "Правая", color: "#7eb6ff", points: points((log) => sideTotals(log)?.right ?? null) },
        ]
      : [
          {
            id: mode,
            name: mode === "weight" ? (mode0 === "assisted" ? "Помощь, кг" : "Вес, кг") : mode === "e1rm" ? "1ПМ" : mode === "volume" ? "Объём" : "Повторы",
            color: "#ff5a1f",
            points: points((log) => {
              if (mode === "weight") return topSetWeight(log);
              if (mode === "e1rm") return bestEpley(log);
              if (mode === "volume") {
                const vol = sessionVolume(log);
                if (vol > 0) return vol;
                return log.sets.reduce((sum, set) => sum + (set.reps ?? 0) + (set.left.reps ?? 0) + (set.right.reps ?? 0), 0) || null;
              }
              const reps = log.unilateral
                ? Math.min(...log.sets.map((s) => s.left.reps ?? s.right.reps ?? Infinity))
                : Math.max(...log.sets.map((s) => s.reps ?? 0));
              return Number.isFinite(reps) && reps !== Infinity ? reps : null;
            }),
          },
        ];

  const namesDiffer = logs.some((row) => row.log.name !== name);

  return (
    <div>
      <TopBar title="График" onBack={() => nav.pop()} />
      <h1 className="display" style={{ fontSize: 26 }}>
        {name}
      </h1>
      {namesDiffer && <p className="hint">История включает упражнение до замены.</p>}
      {found && (
        <p className="meta">
          Сейчас в плане: {formatNum(found.slot.weight)} кг · шаг {formatNum(found.slot.increment)}
          {found.slot.unilateral ? " · прогрессия по слабой стороне" : ""}
        </p>
      )}
      <div className="seg" role="tablist">
        {mode0 !== "time" && mode0 !== "bodyweight" && (
          <button type="button" className={mode === "weight" ? "on" : ""} onClick={() => setMode("weight")}>
            {mode0 === "assisted" ? "Помощь" : "Вес"}
          </button>
        )}
        {mode0 !== "assisted" && mode0 !== "time" && (
          <button type="button" className={mode === "e1rm" ? "on" : ""} onClick={() => setMode("e1rm")}>
            1ПМ
          </button>
        )}
        <button type="button" className={mode === "volume" ? "on" : ""} onClick={() => setMode("volume")}>
          Объём
        </button>
        <button type="button" className={mode === "reps" ? "on" : ""} onClick={() => setMode("reps")}>
          {mode0 === "time" ? "Секунды" : "Повторы"}
        </button>
        {unilateral && (
          <button type="button" className={mode === "sides" ? "on" : ""} onClick={() => setMode("sides")}>
            Левая / правая
          </button>
        )}
      </div>
      <LineChart
        series={series}
        caption={
          mode0 === "assisted" && mode === "weight"
            ? "Меньше килограмм помощи — тяжелее."
            : unilateral && mode === "sides"
              ? "Цель — подтянуть левую к правой."
              : mode === "e1rm"
                ? "Оценка по Эпли: вес × (1 + повторы / 30)."
                : undefined
        }
      />
    </div>
  );
}

function lastLog(sessions: Session[], slotId: string): ExerciseLog | null {
  const done = sessions.filter((s) => s.status === "done").sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  for (const session of done) {
    const log = session.exercises.find((e) => e.slotId === slotId);
    if (log && (log.sets.some((s) => s.reps != null || s.left.reps != null))) return log;
  }
  return null;
}
