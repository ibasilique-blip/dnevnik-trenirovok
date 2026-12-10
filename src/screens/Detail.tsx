import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { musclesFor, techniqueFor } from "../catalog";
import { safeHttpUrl, youtubeSearchUrl } from "../logic";
import { MuscleFigure, MuscleLegend, Tag, TopBar, muscleTitle } from "../parts";
import type { Technique } from "../types";

export function DetailScreen({ workoutId, slotId }: { workoutId: string; slotId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const workout = program.workouts.find((w) => w.id === workoutId);
  const slot = workout?.slots.find((s) => s.id === slotId);
  const [url, setUrl] = useState(slot?.videoUrl ?? "");
  const [urlError, setUrlError] = useState("");
  const [note, setNote] = useState(slot?.userNote ?? "");
  if (!workout || !slot) return <p className="empty">Упражнение не найдено.</p>;
  const map = musclesFor(slot);
  const technique = techniqueFor(slot.contentKey);
  const siblings = program.workouts.flatMap((w) =>
    w.slots
      .filter((s) => s.contentKey && s.contentKey === slot.contentKey && s.id !== slot.id)
      .map((s) => ({ workout: w, slot: s })),
  );

  return (
    <div>
      <TopBar
        title="Упражнение"
        onBack={() => nav.pop()}
        action={
          <button type="button" className="btn-tiny" onClick={() => nav.push({ name: "slot", workoutId, slotId })}>
            План
          </button>
        }
      />
      <h1 className="display" style={{ fontSize: 28 }}>
        {slot.name}
      </h1>
      <div className="chips">
        <Tag tag={slot.coachTag} />
        {slot.trial && <span className="chip trial">На пробу</span>}
        {slot.unilateral && <span className="chip ghost">Сначала левая</span>}
        {slot.loadMode === "assisted" && <span className="chip ghost">Помощь: больше кг — легче</span>}
      </div>
      <div className="map-full" style={{ marginTop: 14 }}>
        <MuscleFigure map={map} title={muscleTitle(slot.name, map)} />
        <MuscleLegend map={map} />
      </div>
      {siblings.length > 0 && (
        <p className="hint">
          То же движение:{" "}
          {siblings.map((s) => (
            <button key={s.slot.id} type="button" className="btn-tiny" onClick={() => nav.push({ name: "detail", workoutId: s.workout.id, slotId: s.slot.id })}>
              {s.workout.name}
            </button>
          ))}
        </p>
      )}
      {technique ? <TechniqueBlock technique={technique} /> : <p className="empty">Для своего упражнения справочника нет. Запишите подсказки ниже.</p>}
      {slot.needsVideo && (
        <label className="check">
          <input type="checkbox" checked={slot.videoDone} onChange={() => diary.patchSlot(workoutId, slotId, { videoDone: !slot.videoDone })} />
          Видео для тренера снято
        </label>
      )}
      <label className="lbl" htmlFor="own-note">
        Свои заметки
      </label>
      <textarea
        id="own-note"
        className="area"
        value={note}
        placeholder="Что поправить в следующий раз"
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => diary.patchSlot(workoutId, slotId, { userNote: note })}
      />
      <label className="lbl" htmlFor="video-url">
        Ссылка на видео техники
      </label>
      <input
        id="video-url"
        className="field"
        inputMode="url"
        placeholder="https://"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setUrlError("");
        }}
        onBlur={() => {
          if (!url.trim()) {
            diary.patchSlot(workoutId, slotId, { videoUrl: "" });
            return;
          }
          const safe = safeHttpUrl(url);
          if (!safe) {
            setUrlError("Нужна обычная ссылка, которая начинается с http.");
            return;
          }
          setUrl(safe);
          diary.patchSlot(workoutId, slotId, { videoUrl: safe });
        }}
      />
      {urlError && <p className="error">{urlError}</p>}
      <div className="row" style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <a className="btn-ghost" style={{ flex: 1 }} href={youtubeSearchUrl(slot.name)} target="_blank" rel="noopener noreferrer">
          Найти видео
        </a>
        {slot.videoUrl && (
          <a className="btn-ghost" style={{ flex: 1 }} href={slot.videoUrl} target="_blank" rel="noopener noreferrer">
            Открыть ссылку
          </a>
        )}
      </div>
    </div>
  );
}

export function LibraryDetailScreen({ libraryId }: { libraryId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const item = diary.program!.library.find((entry) => entry.id === libraryId);
  const [pick, setPick] = useState(false);
  if (!item) return <p className="empty">Нет в библиотеке.</p>;
  const map = musclesFor({ contentKey: item.contentKey, muscleOverride: null });
  const technique = techniqueFor(item.contentKey);
  return (
    <div>
      <TopBar title="На пробу" onBack={() => nav.pop()} />
      <h1 className="display" style={{ fontSize: 28 }}>
        {item.name}
      </h1>
      <p className="meta">{item.blurb}</p>
      {item.suggestion && <p className="hint">{item.suggestion}</p>}
      <div className="map-full">
        <MuscleFigure map={map} title={muscleTitle(item.name, map)} />
        <MuscleLegend map={map} />
      </div>
      {technique && <TechniqueBlock technique={technique} />}
      <div className="dock">
        {!pick ? (
          <button type="button" className="btn-primary" onClick={() => setPick(true)}>
            Добавить в тренировку
          </button>
        ) : (
          <div className="row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {diary.program!.workouts.map((w) => (
              <button
                key={w.id}
                type="button"
                className="btn-ghost"
                onClick={() => {
                  diary.addLibraryItem(w.id, item.id);
                  nav.go({ name: "workout", workoutId: w.id });
                }}
              >
                {w.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TechniqueBlock({ technique }: { technique: Technique }) {
  return (
    <div className="tech">
      <h2>Исходное положение</h2>
      <p>{technique.setup}</p>
      <h2>Как делать</h2>
      <ol>
        {technique.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h2>Дыхание</h2>
      <p>{technique.breathing}</p>
      <h2>Частые ошибки</h2>
      <ul>
        {technique.mistakes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2>Подсказки</h2>
      <ul>
        {technique.cues.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2>Про этот вариант</h2>
      <p>{technique.variant}</p>
    </div>
  );
}
