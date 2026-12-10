import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { mediaFor, musclesFor, techniqueFor, type ExerciseMedia } from "../catalog";
import { formatNum, formatRepRange, safeHttpUrl, youtubeSearchUrl } from "../logic";
import { MuscleFigure, MuscleLegend, Tag, TopBar, muscleTitle } from "../parts";
import type { ExerciseSlot, Technique } from "../types";

function MediaSlot({ media }: { media: ExerciseMedia | null }) {
  if (!media) return null;
  const stills = !media.video && media.stills?.length === 2 ? media.stills : null;
  if (!media.video && !stills && !media.equipment) return null;
  return (
    <div className="media-slot">
      {media.video && <video src={media.video} poster={media.poster} muted autoPlay loop playsInline />}
      {stills && (
        <div className="stills">
          <figure>
            <img src={stills[0]} alt="Старт" />
            <figcaption>Старт</figcaption>
          </figure>
          <span className="stills-arrow" aria-hidden="true" />
          <figure>
            <img src={stills[1]} alt="Финиш" />
            <figcaption>Финиш</figcaption>
          </figure>
        </div>
      )}
      {media.equipment && (
        <figure className="equip">
          <img src={media.equipment} alt="" />
          {media.equipmentName && <figcaption>{media.equipmentName}</figcaption>}
        </figure>
      )}
    </div>
  );
}

function targetOf(slot: Pick<ExerciseSlot, "loadMode" | "weight" | "repMin" | "repMax" | "repsAreMax" | "sets">): string {
  const reps = formatRepRange(slot);
  if (slot.loadMode === "assisted") return `${slot.sets} × ${reps} · помощь ${formatNum(slot.weight)}`;
  if (slot.loadMode === "bodyweight" && slot.weight == null) return `${slot.sets} × ${reps}`;
  if (slot.loadMode === "time") return `${slot.sets} × ${reps}`;
  return `${slot.sets} × ${reps} · ${formatNum(slot.weight)} кг`;
}

export function DetailScreen({ workoutId, slotId }: { workoutId: string; slotId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const workout = program.workouts.find((w) => w.id === workoutId);
  const slot = workout?.slots.find((s) => s.id === slotId);
  const [url, setUrl] = useState(slot?.videoUrl ?? "");
  const [urlError, setUrlError] = useState("");
  const [note, setNote] = useState(slot?.userNote ?? "");
  if (!workout || !slot) return <p className="empty">Нет упражнения.</p>;
  const map = musclesFor(slot);
  const technique = techniqueFor(slot.contentKey);
  const media = mediaFor(slot.contentKey);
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
          <button type="button" className="text-btn" onClick={() => nav.push({ name: "slot", workoutId, slotId })}>
            План
          </button>
        }
      />
      <MediaSlot media={media} />
      <h1 className="session-name">{slot.name}</h1>
      <p className="target">{targetOf(slot)}</p>
      <Tag tag={slot.coachTag} />
      <details className="fold">
        <summary>Мышцы</summary>
        <div className="body">
          <div className="map-full">
            <MuscleFigure map={map} title={muscleTitle(slot.name, map)} />
            <MuscleLegend map={map} />
          </div>
        </div>
      </details>
      <details className="fold">
        <summary>Техника</summary>
        <div className="body">
          {technique ? <TechniqueBlock technique={technique} /> : <p className="empty">Нет справочника.</p>}
        </div>
      </details>
      {siblings.length > 0 && (
        <details className="fold">
          <summary>То же</summary>
          <div className="body">
            {siblings.map((s) => (
              <button key={s.slot.id} type="button" className="row-btn" onClick={() => nav.push({ name: "detail", workoutId: s.workout.id, slotId: s.slot.id })}>
                <span>
                  <strong>{s.workout.name}</strong>
                </span>
              </button>
            ))}
          </div>
        </details>
      )}
      {slot.needsVideo && (
        <label className="check">
          <input type="checkbox" checked={slot.videoDone} onChange={() => diary.patchSlot(workoutId, slotId, { videoDone: !slot.videoDone })} />
          Видео снято
        </label>
      )}
      <details className="fold">
        <summary>Заметки</summary>
        <div className="body">
          <label className="lbl" htmlFor="own-note">
            Заметка
          </label>
          <textarea
            id="own-note"
            className="area"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => diary.patchSlot(workoutId, slotId, { userNote: note })}
          />
          <label className="lbl" htmlFor="video-url">
            Ссылка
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
                setUrlError("Нужна ссылка http.");
                return;
              }
              setUrl(safe);
              diary.patchSlot(workoutId, slotId, { videoUrl: safe });
            }}
          />
          {urlError && <p className="error">{urlError}</p>}
          <div className="row">
            <a className="text-btn" href={youtubeSearchUrl(slot.name)} target="_blank" rel="noopener noreferrer">
              Найти
            </a>
            {slot.videoUrl && (
              <a className="text-btn" href={slot.videoUrl} target="_blank" rel="noopener noreferrer">
                Открыть
              </a>
            )}
          </div>
        </div>
      </details>
      {slot.trial && (
        <div className="row">
          <button type="button" className="btn-tiny" onClick={() => diary.patchSlot(workoutId, slotId, { trial: false })}>
            Оставить
          </button>
          <button
            type="button"
            className="btn-tiny"
            onClick={() => {
              diary.removeSlot(workoutId, slotId);
              nav.pop();
            }}
          >
            Убрать
          </button>
        </div>
      )}
    </div>
  );
}

export function LibraryDetailScreen({ libraryId }: { libraryId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const item = diary.program!.library.find((entry) => entry.id === libraryId);
  const [pick, setPick] = useState(false);
  if (!item) return <p className="empty">Нет в списке.</p>;
  const map = musclesFor({ contentKey: item.contentKey, muscleOverride: null });
  const technique = techniqueFor(item.contentKey);
  const media = mediaFor(item.contentKey);
  return (
    <div>
      <TopBar title="Проба" onBack={() => nav.pop()} />
      <MediaSlot media={media} />
      <h1 className="session-name">{item.name}</h1>
      <p className="target">
        {item.sets} × {formatRepRange(item)}
      </p>
      {item.blurb && <p className="meta clamp">{item.blurb}</p>}
      <details className="fold">
        <summary>Мышцы</summary>
        <div className="body">
          <div className="map-full">
            <MuscleFigure map={map} title={muscleTitle(item.name, map)} />
            <MuscleLegend map={map} />
          </div>
        </div>
      </details>
      <details className="fold">
        <summary>Техника</summary>
        <div className="body">{technique && <TechniqueBlock technique={technique} />}</div>
      </details>
      {item.suggestion && (
        <details className="fold">
          <summary>Куда</summary>
          <div className="body">
            <p className="hint">{item.suggestion}</p>
          </div>
        </details>
      )}
      <div className="dock">
        {!pick ? (
          <button type="button" className="btn-primary" onClick={() => setPick(true)}>
            Добавить
          </button>
        ) : (
          <div className="pair">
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
                {w.name.replace("Тренировка ", "")}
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
      <h2>Старт</h2>
      <p>{technique.setup}</p>
      <h2>Движение</h2>
      <ol>
        {technique.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h2>Дыхание</h2>
      <p>{technique.breathing}</p>
      <h2>Ошибки</h2>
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
      <h2>Вариант</h2>
      <p>{technique.variant}</p>
    </div>
  );
}
