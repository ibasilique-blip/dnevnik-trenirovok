import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { mediaFor, musclesFor, techniqueFor } from "../catalog";
import { guideFor } from "../card-guide";
import { manualEntry, slotLabel } from "../logic";
import { TopBar } from "../parts";
import { IconBack, IconBook, IconCheck, IconChevron, IconMore, IconPlus } from "../icons";
import type { Entry } from "../directory";
import { CardPlayer, type CardPlayerHandle } from "./CardPlayer";
import { CardAtlas } from "./CardAtlas";
import { CardNotes, CardTechnique, Equipment, PlanSheet, Sheet } from "./CardSheets";
import { dose, placements, readFavorites, targetFor, toggleFavorite, type Placement } from "./card-model";
import "./exercise-card.css";

// Keep the 862 reference entries in the existing lazy catalog chunk.
const QuickCue = lazy(() => import("./Library").then(m => ({ default: m.QuickCue })));
const CardSaved = lazy(() => import("./CardSaved"));
const titles = {
  options: "Ещё", plan: "Мой план", technique: "Разбор техники", atlas: "Карта мышц",
  note: "Моя заметка", equipment: "Инвентарь", saved: "Избранное", program: "Упражнения",
  draft: "Черновой показ", pending: "Показ на проверке", remove: "Убрать пробу?",
};
type Panel = keyof typeof titles;
type CardProps = { placement: Placement; entry?: never; workoutId?: never; onAdd?: never }
  | { entry: Entry; workoutId?: string; onAdd?: () => void; placement?: never };

export function DetailScreen({ workoutId, slotId }: { workoutId: string; slotId: string }) {
  const { program } = useDiary();
  const nav = useNav();
  const workout = program!.workouts.find(w => w.id === workoutId);
  const slot = workout?.slots.find(s => s.id === slotId);
  if (!workout || !slot) return <TopBar title="Упражнение не найдено" onBack={nav.pop} />;
  return <ExerciseCard key={workoutId + ":" + slotId} placement={{ workout, slot }} />;
}

export function ExerciseCard({ entry, placement, workoutId, onAdd }: CardProps) {
  const diary = useDiary();
  const { active } = diary;
  const program = diary.program!;
  const nav = useNav();
  const assigned = entry ? placements(program, entry.contentKey) : [];
  const current = placement ?? assigned.find(p => p.workout.id === workoutId)
    ?? assigned.find(p => p.workout.id === active?.workoutId) ?? assigned[0];
  const slot = current?.slot;
  const workout = current?.workout;
  const target = useMemo(() => slot && workout
    ? dose(targetFor(program, active, { workout, slot })) : null, [slot, workout, program, active]);
  const key = entry?.contentKey ?? slot?.contentKey ?? null;
  const name = entry?.name ?? slot!.name;
  const guide = guideFor(key);
  const technique = techniqueFor(key);
  const media = mediaFor(key);
  const map = slot ? musclesFor(slot) : entry!.map;
  const labels = guide?.labels ?? ["Старт", "Движение", "Возврат"];
  const player = useRef<CardPlayerHandle>(null);
  const [phase, setPhase] = useState(0);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saved, setSaved] = useState(readFavorites);
  const [storageError, setStorageError] = useState(false);
  const hasShow = !!(media?.video && guide?.timing || media?.stills && guide?.stills);
  const visual = hasShow && !failed;
  const pending = !hasShow && !!(media?.video || media?.stills);
  const busy = workout && active?.workoutId === workout.id;
  const trial = slot?.trial && !busy && !entry;
  const favorite = key && saved.includes(key);
  const open = (p: Panel) => { player.current?.pause(); setPanel(p); };
  const close = () => setPanel(null);
  const jump = (slotId: string) => {
    close();
    if (workout && slotId !== slot?.id) nav.push({ name: "detail", workoutId: workout.id, slotId });
  };
  const move = (n: number) => {
    if (!slot || !workout) return;
    const list = workout.slots;
    jump(list[(list.indexOf(slot) + n + list.length) % list.length].id);
  };
  const toggle = () => {
    if (!key) return;
    try { setSaved(toggleFavorite(key)); setStorageError(false); }
    catch { setStorageError(true); }
  };
  const savedLabel = favorite ? "Убрать из избранного" : "В избранное";
  const isDb = key?.startsWith("db:");
  const equipment = media?.equipment && <button type="button" onClick={() => open("equipment")}>Инвентарь</button>;

  return <article className="ec-card" aria-labelledby="ec-name">
    <header className="ec-nav">
      <button type="button" className="ec-back" aria-label="Назад" onClick={nav.pop}><IconBack /></button>
      {workout ? <button type="button" className="ec-context" aria-haspopup="dialog" onClick={() => open("program")}>
        <span>{workout.name}</span><IconChevron width={16} height={16} />
      </button> : <button type="button" className="ec-context" onClick={nav.pop}>Каталог</button>}
      {!entry && <button type="button" onClick={() => nav.push({ name: "library", workoutId: workout?.id })}>Каталог</button>}
      <button type="button" className="ec-more" aria-label="Ещё" aria-haspopup="dialog" onClick={() => open("options")}><IconMore /></button>
    </header>
    <div className={"ec-layout" + (visual ? "" : " ec-reading")}>
      <div className="ec-heading">
        <h1 id="ec-name">{name}</h1>
        {target ? <p>{target.label}{target.load && <span> · {target.load}</span>}</p>
          : entry && <p>{[entry.kind, entry.gear, entry.sides && "На каждую сторону"].filter(Boolean).join(" · ")}</p>}
      </div>
      {visual && media && <div className="ec-media">
        <CardPlayer ref={player} name={name} media={media} timing={guide?.timing} phase={phase} labels={labels}
          onPhase={setPhase} onInfo={() => open("draft")} onFailure={() => setFailed(true)} />
      </div>}
      <section className="ec-work" aria-label="Техника">
        {guide ? <div className="ec-steps" role="group" aria-label="Этапы упражнения">
          {guide.steps.map((text, i) => {
            const line = <><span>{labels[i]}</span><span>{text}</span></>;
            return visual ? <button type="button" className="ec-step" key={i} aria-pressed={phase === i}
              onClick={() => { setPhase(i); player.current?.seek(i); }}>{line}</button>
              : <div className="ec-step" key={i}>{line}</div>;
          })}
        </div> : <div className="ec-cue">
          {entry?.cue || (isDb && key ? <Suspense fallback={<p>Загрузка…</p>}><QuickCue contentKey={key} /></Suspense>
            : technique?.setup || slot?.userNote || slot?.note || "Для этого упражнения можно добавить свою заметку и видео.")}
        </div>}
        {failed && <p className="ec-muted" role="status">Показ недоступен. Инструкция сохранена.</p>}
        {(technique || visual || media?.equipment || failed) && <div className="ec-links">
          {technique && <button type="button" onClick={() => open("technique")}><IconBook width={18} height={18} />Разбор техники</button>}
          {visual && <button type="button" onClick={() => open("atlas")}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" aria-hidden="true">
              <path d="M8.8 3.2 6.2 5 3.5 6.3 2 11l3.8 1.6L7 10l.8 4.5L7 20c3 .9 7 .9 10 0l-.8-5.5L17 10l1.2 2.6L22 11l-1.5-4.7L17.8 5l-2.6-1.8a3.2 3.2 0 0 1-6.4 0ZM7 10l5 1 5-1m-5 1v4" />
            </svg>Мышцы</button>}
          {!hasShow && (pending ? <button type="button" onClick={() => open("pending")}>Показ на проверке</button> : equipment)}
          {failed && <button type="button" onClick={() => { setPhase(0); setFailed(false); }}>Повторить загрузку</button>}
        </div>}
        {manualEntry(key) && <p className="ec-muted">Объём задаётся вручную, без оценки запаса и автоматической прибавки.</p>}
        {onAdd && <button className="btn-primary ec-add" type="button" onClick={onAdd}>
          <IconPlus width={19} height={19} />{slot ? "В другую тренировку" : "Добавить на пробу"}
        </button>}
        {trial && <div className="ec-links">
          <button type="button" onClick={() => diary.patchSlot(workout!.id, slot.id, { trial: false })}>Оставить в плане</button>
          <button type="button" onClick={() => open("remove")}>Убрать пробу</button>
        </div>}
      </section>
      {!visual && <div className="ec-media">
        <CardAtlas map={map} name={name} onExpand={() => open("atlas")} />
      </div>}
    </div>
    {panel && <Sheet title={panel === "program" && workout ? workout.name : titles[panel]} close={close}>
      {panel === "options" && <>
        <div className="ec-menu">
          {slot && <button type="button" onClick={() => open("plan")}>Мой план<IconChevron /></button>}
          {slot && <button type="button" onClick={() => open("note")}>
            {slot.userNote || slot.videoUrl ? "Моя заметка" : "Добавить заметку"}<IconChevron />
          </button>}
          {key && <button type="button" onClick={toggle} aria-pressed={!!favorite}>
            {savedLabel}{favorite && <IconCheck />}</button>}
          {storageError && <p role="alert">Не удалось сохранить закладку на устройстве.</p>}
          {!!saved.length && <button type="button" onClick={() => open("saved")}>Избранное<IconChevron /></button>}
          {(hasShow || pending) && equipment}
          {trial && <button type="button" onClick={() => open("remove")}>Убрать пробу</button>}
        </div>
        {workout && workout.slots.length > 1 && <div className="ec-pager">
          <button type="button" onClick={() => move(-1)}><IconBack width={16} />Предыдущее</button>
          <button type="button" onClick={() => move(1)}>Следующее<IconChevron width={16} /></button>
        </div>}
      </>}
      {panel === "program" && workout?.slots.map(s => <button key={s.id} type="button" className="ec-action"
        aria-current={s === slot ? "true" : undefined} onClick={() => jump(s.id)}>
        <span>{slotLabel(s)} · {s.name}</span>{s === slot ? <IconCheck /> : <IconChevron />}
      </button>)}
      {panel === "saved" && <Suspense fallback={<p>Загрузка…</p>}><CardSaved keys={saved} close={close} /></Suspense>}
      {panel === "plan" && current && <PlanSheet placement={current} />}
      {panel === "note" && current && <CardNotes placement={current} close={close} />}
      {panel === "technique" && technique && <CardTechnique technique={technique} suggestion={entry?.preset?.suggestion} />}
      {panel === "atlas" && <CardAtlas map={map} name={name} />}
      {panel === "equipment" && media?.equipment && <Equipment src={media.equipment} name={media.equipmentName || "Инвентарь"} />}
      {panel === "draft" && <div className="ec-text"><p>Демонстрация из дневника пока не подтверждена тренером.</p>
        <p>Нажмите на этап под показом, чтобы рассмотреть положение тела.</p></div>}
      {panel === "pending" && <div className="ec-text"><p>Для этого варианта упражнения демонстрация ещё не подтверждена. Пока доступны инструкция и карта мышц.</p></div>}
      {panel === "remove" && trial && workout && <>
        <p>«{slot.name}» исчезнет из тренировки. В каталоге упражнение останется.</p>
        <div className="ec-pager">
          <button type="button" onClick={close}>Отмена</button>
          <button type="button" className="danger" onClick={() => { diary.removeSlot(workout.id, slot.id); nav.pop(); }}>Убрать</button>
        </div>
      </>}
    </Sheet>}
  </article>;
}
