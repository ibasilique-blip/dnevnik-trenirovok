import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { formatRepRange } from "../logic";
import type { ExerciseSlot, LoadMode, MuscleMap } from "../types";
import { ALL_MUSCLES, MUSCLE_LABELS } from "../types";
import { musclesFor } from "../catalog";
import { DecimalInput, TopBar, muscleCycle, slotIndexLabel } from "../parts";

export function EditorScreen({ workoutId }: { workoutId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const workout = diary.program!.workouts.find((w) => w.id === workoutId);
  if (!workout) return <p className="empty">Нет тренировки.</p>;
  return (
    <div>
      <TopBar title={workout.name} onBack={() => nav.pop()} />
      <p className="meta">Нажмите на упражнение, чтобы изменить план или выбрать замену.</p>
      {workout.slots.map((slot, index) => (
        <div key={slot.id} className="row-btn">
          <button type="button" style={{ flex: 1, textAlign: "left" }} onClick={() => nav.push({ name: "slot", workoutId, slotId: slot.id })}>
            <strong>
              {slotIndexLabel(slot)} {slot.name}
            </strong>
            <small>
              {slot.sets} × {formatRepRange(slot)}
              {slot.trial ? " · на пробу" : ""}
            </small>
          </button>
          <button type="button" className="btn-tiny" disabled={index===0} onClick={() => diary.reorder(workoutId, index, -1)}>
            Выше
          </button>
          <button type="button" className="btn-tiny" disabled={index===workout.slots.length-1} onClick={() => diary.reorder(workoutId, index, 1)}>
            Ниже
          </button>
        </div>
      ))}
      <button type="button" className="btn-primary" style={{ marginTop: 16 }}
        onClick={() => nav.push({ name: "library", workoutId })}>
        Выбрать из каталога
      </button>
      <button
        type="button"
        className="btn-ghost"
        style={{ marginTop: 16 }}
        onClick={() => {
          const id = diary.addBlank(workoutId);
          if (id) nav.push({ name: "slot", workoutId, slotId: id });
        }}
      >
        Создать своё упражнение
      </button>
    </div>
  );
}

export function SlotEditor({ workoutId, slotId }: { workoutId: string; slotId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const slot = program.workouts.find((w) => w.id === workoutId)?.slots.find((s) => s.id === slotId);
  const [armed, setArmed] = useState(false);
  if (!slot) return <p className="empty">Карточка не найдена.</p>;
  const muscles = musclesFor(slot);

  function patch(partial: Partial<ExerciseSlot>, touch = true) {
    diary.patchSlot(workoutId, slotId, partial, touch);
  }

  function setMuscles(next: MuscleMap) {
    patch({ muscleOverride: next });
  }

  return (
    <div>
      <TopBar title="Карточка" onBack={() => nav.pop()} />
      <label className="lbl" htmlFor="ex-name">
        Название
      </label>
      <input id="ex-name" className="field" value={slot.name} onChange={(e) => patch({ name: e.target.value })} />
      <div className="pair">
        <div>
          <label className="lbl" htmlFor="group">
            Группа
          </label>
          <input id="group" className="field" value={slot.group} onChange={(e) => patch({ group: e.target.value })} />
        </div>
        <div>
          <label className="lbl" htmlFor="letter">
            Буква
          </label>
          <input id="letter" className="field" value={slot.letter} onChange={(e) => patch({ letter: e.target.value })} />
        </div>
      </div>
      <label className="lbl" htmlFor="mode">
        Тип нагрузки
      </label>
      <select id="mode" className="select" value={slot.loadMode} onChange={(e) => patch({ loadMode: e.target.value as LoadMode })}>
        <option value="weight">Обычный вес</option>
        <option value="assisted">Помощь, гравитрон</option>
        <option value="bodyweight">Свой вес</option>
        <option value="time">Время, секунды</option>
      </select>
      <div className="pair">
        <div>
          <label className="lbl">Подходы</label>
          <DecimalInput label="Подходы" value={slot.sets} onValue={(n) => patch({ sets: Math.max(1, Math.round(n ?? 1)) })} />
        </div>
        <div>
          <label className="lbl">Шаг веса</label>
          <DecimalInput label="Шаг" value={slot.increment} onValue={(n) => patch({ increment: n ?? slot.increment })} />
        </div>
      </div>
      <div className="pair">
        <div>
          <label className="lbl">{slot.loadMode === "time" ? "Секунды от" : "Повторы от"}</label>
          <DecimalInput label="Минимум" value={slot.repMin} onValue={(n) => patch({ repMin: Math.round(n ?? 0), seedRepMin: slot.seedRepMin })} />
        </div>
        <div>
          <label className="lbl">{slot.loadMode === "time" ? "Секунды до" : "Повторы до"}</label>
          <DecimalInput label="Максимум" value={slot.repMax} onValue={(n) => patch({ repMax: Math.round(n ?? 0) })} />
        </div>
      </div>
      <label className="lbl">Вес в плане</label>
      <DecimalInput label="Вес в плане" value={slot.weight} onValue={(n) => patch({ weight: n })} />
      <label className="lbl" htmlFor="wnote">
        Пометка к весу
      </label>
      <input id="wnote" className="field" value={slot.weightNote} placeholder="например 47/28.5" onChange={(e) => patch({ weightNote: e.target.value })} />
      <label className="check">
        <input type="checkbox" checked={slot.repsAreMax} onChange={() => patch({ repsAreMax: !slot.repsAreMax })} />
        Повторы «max», без верхней границы
      </label>
      <label className="check">
        <input type="checkbox" checked={slot.unilateral} onChange={() => patch({ unilateral: !slot.unilateral })} />
        Левая и правая отдельно
      </label>
      <label className="check">
        <input type="checkbox" checked={slot.needsVideo} onChange={() => patch({ needsVideo: !slot.needsVideo }, false)} />
        Нужно видео тренеру
      </label>
      <label className="check">
        <input type="checkbox" checked={slot.trial} onChange={() => patch({ trial: !slot.trial }, false)} />
        На пробу
      </label>
      <label className="lbl" htmlFor="swap">
        Заменить упражнение, историю оставить
      </label>
      <select
        id="swap"
        className="select"
        value=""
        onChange={(e) => {
          const item = program.library.find((entry) => entry.id === e.target.value);
          if (!item) return;
          patch({
            name: item.name,
            contentKey: item.contentKey,
            loadMode: item.loadMode,
            unilateral: item.unilateral,
            sets: item.sets,
            repMin: item.repMin,
            repMax: item.repMax,
            repsAreMax: item.repsAreMax,
            increment: item.increment,
            muscleOverride: null,
            trial: true,
          });
        }}
      >
        <option value="">Выберите из пробных</option>
        {program.library.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <p className="hint">Заметки и ссылка на видео останутся. Сотрите их в карточке, если они были про старое упражнение.</p>
      <details className="fold"><summary>Работающие мышцы</summary>
      <p className="hint">Одно нажатие выбирает основную мышцу, второе — дополнительную, третье снимает выбор.</p>
      <div className="muscle-pick">
        {ALL_MUSCLES.map((id) => {
          const cls = muscles.primary.includes(id) ? "pri" : muscles.secondary.includes(id) ? "sec" : "";
          return (
            <button key={id} type="button" className={cls} onClick={() => setMuscles(muscleCycle(muscles, id))}>
              {MUSCLE_LABELS[id]}
            </button>
          );
        })}
      </div>
      </details>
      {!armed ? (
        <button type="button" className="btn-danger" style={{ marginTop: 18 }} onClick={() => setArmed(true)}>
          Удалить из тренировки
        </button>
      ) : (
        <div className="banner">
          <strong>Убрать упражнение из списка?</strong>
          <p className="hint">Старые записи останутся в истории и в графике «Вне программы».</p>
          <div className="row">
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                diary.removeSlot(workoutId, slotId);
                nav.pop();
              }}
            >
              Удалить
            </button>
            <button type="button" className="btn-tiny" onClick={() => setArmed(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
