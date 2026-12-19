import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { safeHttpUrl, youtubeSearchUrl } from "../logic";
import { IconChevron, IconClose } from "../icons";
import { useNav } from "../nav";
import { useDiary } from "../store";
import { Tag } from "../parts";
import type { Technique } from "../types";
import { dose, placements, type Placement } from "./card-model";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const sheet = ref.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  useLayoutEffect(() => {
    const sheet = ref.current!;
    sheet.scrollTop = 0;
    sheet.querySelector("button")?.focus({ preventScroll: true });
  }, [title]);
  return <dialog ref={ref} className="ec-sheet" aria-labelledby="ec-title"
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <header><h2 id="ec-title">{title}</h2>
        <button type="button" aria-label="Закрыть" onClick={close}><IconClose /></button>
      </header>
      <div className="ec-pane">{children}</div>
    </div>
  </dialog>;
}

export function CardTechnique({ technique: t, suggestion }: { technique: Technique; suggestion?: string }) {
  return <section className="ec-text">
    <h3>Подготовка</h3><p>{t.setup}</p>
    <h3>Движение</h3><ol>{t.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    <h3>Дыхание</h3><p>{t.breathing}</p>
    <h3>Частые ошибки</h3><ul>{t.mistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
    <h3>Ориентиры</h3><p>{t.cues.join(" · ")}</p>
    {t.variant && <details><summary>Вариант упражнения</summary><p>{t.variant}</p></details>}
    {suggestion && <p className="ec-muted">{suggestion}</p>}
  </section>;
}

export function PlanSheet({ placement }: { placement: Placement }) {
  const { program, active } = useDiary();
  const nav = useNav();
  const { workout, slot } = placement;
  const siblings = placements(program!, slot.contentKey).filter(p => p.slot.id !== slot.id);
  const { label, load } = dose(slot);
  return <div className="ec-text">
    <h3>{workout.name}</h3><p>{slot.name}</p>
    <p>{label}{load && " · " + load}</p>
    {slot.coachTag && <p><Tag tag={slot.coachTag} /></p>}
    {slot.weightNote && <p>Пометка к весу · {slot.weightNote}</p>}
    {slot.note && <p>{slot.note}</p>}
    {active?.workoutId === workout.id && <p className="ec-muted">Здесь указан базовый план. В карточке показана нагрузка начатой тренировки.</p>}
    <button type="button" className="ec-action" onClick={() => nav.push({ name: "slot", workoutId: workout.id, slotId: slot.id })}>
      Изменить план<IconChevron />
    </button>
    {!!siblings.length && <h3>Другие назначения</h3>}
    {siblings.map(p => <button className="ec-action" type="button" key={p.slot.id}
      onClick={() => nav.push({ name: "detail", workoutId: p.workout.id, slotId: p.slot.id })}>
      <span>{p.workout.name}<small>{p.slot.name}</small></span><IconChevron />
    </button>)}
  </div>;
}

export function CardNotes({ placement, close }: { placement: Placement; close: () => void }) {
  const diary = useDiary();
  const { workout, slot } = placement;
  const [note, setNote] = useState(slot.userNote);
  const [url, setUrl] = useState(slot.videoUrl);
  const [error, setError] = useState(false);
  const current = diary.active?.workoutId === workout.id &&
    diary.active.exercises.find(e => e.slotId === slot.id);
  const [done, setDone] = useState(current ? current.videoDone : slot.videoDone);
  const safe = url.trim() ? safeHttpUrl(url) : "";
  return <form onSubmit={event => {
    event.preventDefault();
    if (safe === null) { setError(true); return; }
    diary.patchSlot(workout.id, slot.id, {
      userNote: note, videoUrl: safe, ...(slot.needsVideo ? { videoDone: done } : {}),
    });
    if (slot.needsVideo && current && done !== current.videoDone) {
      diary.patchActive(s => ({ ...s, exercises: s.exercises.map(log =>
        log.slotId === slot.id ? { ...log, videoDone: done } : log) }));
    }
    close();
  }}>
    <p className="ec-muted">{slot.name} · {workout.name}</p>
    <label className="lbl" htmlFor="ec-note">Заметка</label>
    <textarea className="area" id="ec-note" rows={4} value={note} onChange={e => setNote(e.target.value)} />
    <label className="lbl" htmlFor="ec-url">Ссылка на видео</label>
    <input className="field" id="ec-url" inputMode="url" placeholder="https://" value={url}
      onChange={e => { setUrl(e.target.value); setError(false); }} />
    {error && <p className="error" role="alert">Проверьте адрес видео.</p>}
    <div className="ec-links">
      {safe && <a target="_blank" rel="noopener noreferrer" href={safe}>Открыть видео</a>}
      <a href={youtubeSearchUrl(slot.name)} target="_blank" rel="noopener noreferrer">Искать на YouTube</a>
    </div>
    {slot.needsVideo && <label className="check">
      <input type="checkbox" checked={done} onChange={e => setDone(e.target.checked)} />Видео для тренера снято
    </label>}
    <button className="btn-primary ec-save" type="submit">Сохранить</button>
  </form>;
}

export function Equipment({ src, name }: { src: string; name: string }) {
  const [broken, setBroken] = useState(false);
  return <figure className="ec-gear">
    {broken ? <p>Изображение недоступно.</p> : <img src={src} alt={name} onError={() => setBroken(true)} />}
    <figcaption>{name}</figcaption>
  </figure>;
}
