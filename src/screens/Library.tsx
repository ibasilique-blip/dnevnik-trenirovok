import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { musclesFor } from "../catalog";
import { formatRepRange } from "../logic";
import { MuscleFigure, muscleTitle } from "../parts";

export function LibraryScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const [pick, setPick] = useState<string | null>(null);
  return (
    <div>
      <h1 className="display">На пробу</h1>
      <p className="meta">Этих упражнений нет в программе. Добавьте в любую тренировку — карточка будет с меткой «На пробу».</p>
      <div className="banner">
        <strong>Куда их обычно ставят</strong>
        <p className="hint">Паллоф-пресс или мёртвый жук могут заменить русский твист в тренировке 2. Болгарский сплит-присед — вместо разгибания голени или сразу после него.</p>
      </div>
      {program.library.map((item) => {
        const map = musclesFor({ contentKey: item.contentKey, muscleOverride: null });
        return (
          <article key={item.id} className="card">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 96px", gap: 8 }}>
              <div>
                <h2>{item.name}</h2>
                <p className="hint">{item.blurb}</p>
                <p className="hint">
                  {item.sets} × {formatRepRange(item)}
                  {item.unilateral ? " · на сторону" : ""}
                </p>
              </div>
              <button type="button" className="map-btn" aria-label="Открыть технику" onClick={() => nav.push({ name: "libraryDetail", libraryId: item.id })}>
                <MuscleFigure map={map} labelled={false} title={muscleTitle(item.name, map)} />
              </button>
            </div>
            {item.suggestion && <p className="hint">{item.suggestion}</p>}
            <div className="row" style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button type="button" className="btn-tiny" onClick={() => nav.push({ name: "libraryDetail", libraryId: item.id })}>
                Техника
              </button>
              <button type="button" className="btn-tiny" onClick={() => setPick((cur) => (cur === item.id ? null : item.id))}>
                Добавить
              </button>
            </div>
            {pick === item.id && (
              <div className="row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                {program.workouts.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      diary.addLibraryItem(w.id, item.id);
                      setPick(null);
                      nav.push({ name: "workout", workoutId: w.id });
                    }}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
