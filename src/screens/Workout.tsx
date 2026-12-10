import { useDiary } from "../store";
import { useNav } from "../nav";
import { formatNum, formatRepRange, groupSlots, slotLabel } from "../logic";
import { TopBar } from "../parts";
import type { ExerciseSlot } from "../types";

function prescription(slot: ExerciseSlot): string {
  const reps = formatRepRange(slot);
  const bits = [`${slot.sets} × ${reps}`];
  if (slot.loadMode === "assisted") bits.push(`помощь ${formatNum(slot.weight)}`);
  else if (slot.loadMode === "bodyweight" && slot.weight == null) bits.push("свой вес");
  else if (slot.loadMode !== "time" && slot.weight != null) bits.push(`${formatNum(slot.weight)} кг`);
  if (slot.trial) bits.push("проба");
  return bits.join(" · ");
}

export function WorkoutScreen({ workoutId }: { workoutId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const workout = program.workouts.find((w) => w.id === workoutId);
  if (!workout) return <p className="empty">Нет тренировки.</p>;
  const groups = groupSlots(workout.slots);

  return (
    <div>
      <TopBar title={workout.name} onBack={() => nav.pop()} />
      {groups.map((group) => (
        <div key={group[0].id} className={group.length > 1 ? "set-group multi" : "set-group"}>
          {group.map((slot) => (
            <article key={slot.id} className="ex">
              <span className="idx">{slotLabel(slot)}</span>
              <button type="button" className="ex-open" onClick={() => nav.push({ name: "detail", workoutId, slotId: slot.id })}>
                <span className="ex-name">{slot.name}</span>
                <span className="ex-plan">{prescription(slot)}</span>
              </button>
            </article>
          ))}
        </div>
      ))}
      <button type="button" className="text-btn" onClick={() => nav.push({ name: "edit", workoutId })}>
        Изменить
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
          {diary.active?.workoutId === workoutId ? "Продолжить" : "Начать"}
        </button>
      </div>
    </div>
  );
}
