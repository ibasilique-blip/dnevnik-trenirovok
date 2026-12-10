import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { formatLogSummary, groupSlots, sideTotals, slotLabel } from "../logic";
import { musclesFor } from "../catalog";
import { MuscleFigure, MuscleLegend, PlanBoxes, Tag, TopBar, muscleTitle } from "../parts";
import { IconChevron } from "../icons";
import type { ExerciseSlot, Session } from "../types";

export function WorkoutScreen({ workoutId }: { workoutId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const workout = program.workouts.find((w) => w.id === workoutId);
  const [open, setOpen] = useState<string | null>(null);
  if (!workout) return <p className="empty">Тренировка не найдена.</p>;
  const groups = groupSlots(workout.slots);

  return (
    <div>
      <TopBar title={workout.name} onBack={() => nav.pop()} />
      <p className="coach-chip">{program.coachLabel}</p>
      <div style={{ height: 12 }} />
      {groups.map((group) => (
        <div key={group[0].id} className={group.length > 1 ? "set-group multi" : "set-group"}>
          {group.map((slot) => (
            <ExerciseBlock
              key={slot.id}
              slot={slot}
              sessions={diary.sessions}
              open={open === slot.id}
              onToggle={() => setOpen((cur) => (cur === slot.id ? null : slot.id))}
              onOpen={() => nav.push({ name: "detail", workoutId, slotId: slot.id })}
              onVideo={() => diary.patchSlot(workoutId, slot.id, { videoDone: !slot.videoDone })}
              onKeep={() => diary.patchSlot(workoutId, slot.id, { trial: false })}
              onRemove={() => diary.removeSlot(workoutId, slot.id)}
            />
          ))}
        </div>
      ))}
      <button type="button" className="btn-ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => nav.push({ name: "edit", workoutId })}>
        Изменить программу
      </button>
      <div className="dock">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            if (diary.active && diary.active.workoutId !== workoutId) {
              nav.push({ name: "session" });
              return;
            }
            if (!diary.active) diary.startWorkout(workoutId);
            nav.push({ name: "session" });
          }}
        >
          {diary.active?.workoutId === workoutId ? "Продолжить" : "Начать тренировку"}
        </button>
      </div>
    </div>
  );
}

function ExerciseBlock({
  slot,
  sessions,
  open,
  onToggle,
  onOpen,
  onVideo,
  onKeep,
  onRemove,
}: {
  slot: ExerciseSlot;
  sessions: Session[];
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onVideo: () => void;
  onKeep: () => void;
  onRemove: () => void;
}) {
  const map = musclesFor(slot);
  const last = [...sessions]
    .filter((s) => s.status === "done")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .map((s) => s.exercises.find((e) => e.slotId === slot.id))
    .find(Boolean);
  const summary = last ? formatLogSummary(last) : "";
  const totals = last ? sideTotals(last) : null;
  const delta = totals ? totals.right - totals.left : 0;

  return (
    <article className="ex">
      <div className="badge" aria-hidden="true">
        {slotLabel(slot)}
      </div>
      <div>
        <div className="ex-head">
          <button type="button" className="ex-open" onClick={onOpen}>
            <span className="ex-name">{slot.name}</span>
            <IconChevron />
          </button>
          <button type="button" className="map-btn" aria-expanded={open} aria-label={open ? "Скрыть мышцы" : "Показать мышцы"} onClick={onToggle}>
            <MuscleFigure map={map} title={muscleTitle(slot.name, map)} labelled={false} />
          </button>
        </div>
        <div className="chips">
          <Tag tag={slot.coachTag} />
          {slot.trial && <span className="chip trial">На пробу</span>}
          {slot.unilateral && <span className="chip ghost">Левая / правая</span>}
          {slot.needsVideo && !slot.videoDone && (
            <button type="button" className="chip video" onClick={onVideo}>
              Нужно видео
            </button>
          )}
          {slot.needsVideo && slot.videoDone && (
            <button type="button" className="chip" onClick={onVideo}>
              Видео снято
            </button>
          )}
        </div>
        <PlanBoxes slot={slot} />
        {summary && <p className="last">Прошлый раз: {summary}</p>}
        {totals && delta !== 0 && (
          <p className="asym">{delta > 0 ? `Левая меньше на ${delta}` : `Правая меньше на ${-delta}`}</p>
        )}
        {slot.trial && (
          <div className="chips">
            <button type="button" className="btn-tiny" onClick={onKeep}>
              Закрепить в программе
            </button>
            <button type="button" className="btn-tiny" onClick={onRemove}>
              Убрать
            </button>
          </div>
        )}
        {open && (
          <div className="map-full">
            <MuscleFigure map={map} title={muscleTitle(slot.name, map)} />
            <MuscleLegend map={map} />
          </div>
        )}
      </div>
    </article>
  );
}
