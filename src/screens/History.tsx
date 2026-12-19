import { GymEffort, SportsHistory } from "./Load";
import { sideName } from "../orientation";
import { useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import type { ExerciseLog, LoggedSet, Session } from "../types";
import { manualEntry, formatNum } from "../logic";
import { DecimalInput, RirPicker, TopBar, formatWhen } from "../parts";
import { IconChevron } from "../icons";

const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" });
const duration = (s: Session) => s.finishedAt ? Math.max(1, Math.round((s.finishedAt - s.startedAt) / 60000)) : 0;
const value = (n: number | null) => formatNum(n).replace(".", ",");
const spare = (n: number | null) => n === 4 ? "4+" : value(n);
const recorded = (log: ExerciseLog, set: LoggedSet) =>
  log.unilateral ? set.left.reps != null || set.right.reps != null : set.reps != null;

export function HistoryScreen() {
  const { sessions, active } = useDiary();
  const nav = useNav();
  const done = sessions.filter(s => s.status === "done").sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  const months = new Map<string, Session[]>();
  for (const session of done) {
    const label = monthLabel.format(session.finishedAt ?? session.startedAt);
    if (!months.has(label)) months.set(label, []);
    months.get(label)!.push(session);
  }
  return (
    <div className="records">
      <TopBar title="История" onBack={nav.pop} />
      <SportsHistory/>
      {!done.length && <>
        <h2 className="session-name">Пока нет тренировок в зале</h2>
        <p className="hint">Здесь можно будет посмотреть подходы, заметки и рекомендации после каждой тренировки.</p>
        <button type="button" className="btn-ghost" onClick={() => nav.go({ name: "home" })}>
          {active ? "К текущей тренировке" : "К плану тренировки"}
        </button>
      </>}
      {[...months].map(([label, rows]) => (
        <section key={label}>
          <div className="records-subhead">
            <h2>{label[0].toUpperCase() + label.slice(1)}</h2>
            <span>{rows.reduce((sum, row) => sum + duration(row), 0)} мин</span>
          </div>
          {rows.map(session => (
            <button key={session.id} type="button" className="row-btn records-link"
              onClick={() => nav.push({ name: "sessionDetail", sessionId: session.id })}>
              <span>
                <strong>{session.workoutName}</strong>
                <small>{formatWhen(session.finishedAt ?? session.startedAt)}{session.deloadApplied && " · разгрузка"}</small>
              </span>
              <span className="records-number">{duration(session)} мин</span>
              <IconChevron width={17} height={17} />
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

export function summary(log: ExerciseLog) {
  const sets = log.sets.filter(set => recorded(log, set));
  if (!sets.length) return "Нет записанных подходов";
  const prefix = log.loadMode === "assisted" ? "Помощь " : "";
  const weights = [...new Set(sets.map(s => s.weight).filter((w): w is number => w != null))].sort((a,b) => a-b);
  const weight = weights.length && (log.loadMode !== "bodyweight" || weights.at(-1)! > 0)
    ? prefix + value(weights[0]) + (weights.length > 1 ? "–" + value(weights.at(-1)!) : "") + " кг · "
    : "";
  const entries = sets.map(set => log.unilateral ? value(set.left.reps) + "/" + value(set.right.reps) : value(set.reps));
  return weight + entries.join(", ") + (log.loadMode === "time" ? " с" : "") + (log.unilateral ? " · Л/П" : "");
}

function Results({ log }: { log: ExerciseLog }) {
  const hasWeight = log.loadMode !== "time" && log.sets.some(s => s.weight != null && (log.loadMode !== "bodyweight" || s.weight > 0));
  const hasRir = !manualEntry(log.contentKey);
  return <>
    {log.sets.some(s => recorded(log, s)) && <table className="records-table" aria-label={log.name}>
      <thead><tr>
        <th>Подход</th>
        {hasWeight && <th>{log.loadMode === "assisted" ? "Помощь, кг" : "Вес, кг"}</th>}
        <th>{log.loadMode === "time" ? "Секунды" : "Повторы"}</th>
        {hasRir && <th>Запас</th>}
      </tr></thead>
      {log.sets.map((set, i) => (
        <tbody key={i}>
          {(log.unilateral ? (["left","right"] as const) : ([null] as const)).map(side => {
            const data = side ? set[side] : set;
            return <tr key={side || "both"}>
              <th scope="row">{i+1}{side && (side==="left" ? " · Левая" : " · Правая")}</th>
              {hasWeight && side!=="right" && <td rowSpan={log.unilateral ? 2 : 1}>{recorded(log, set) ? value(set.weight) : "—"}</td>}
              <td className="completed-reps">{value(data.reps)}</td>
              {hasRir && <td className="remaining-reps">{spare(data.rir)}</td>}
            </tr>;
          })}
        </tbody>
      ))}
    </table>}
    {log.note && <p className="records-note">{log.note}</p>}
    {log.reason && <p className="hint">{log.reason}</p>}
  </>;
}

function SetEditor({ log, index, patch }: {
  log: ExerciseLog;
  index: number;
  patch: (recipe: (set: LoggedSet) => LoggedSet) => void;
}) {
  const set = log.sets[index];
  const isTime = log.loadMode === "time";
  const weight = log.loadMode === "assisted" ? "Помощь, кг" : "Вес, кг";
  const manual = manualEntry(log.contentKey);
  return (
    <fieldset>
      <legend>Подход {index + 1}</legend>
      {log.loadMode !== "time" && <label>
        <span>{weight}</span>
        <DecimalInput label={weight} value={set.weight} onValue={n => patch(item => ({ ...item, weight: n }))} />
      </label>}
      {log.unilateral ? (["left", "right"] as const).map(side => {
        const title = sideName(log.contentKey,side);
        const field = isTime ? "Секунды" : "Повторы";
        return <div className="edit-side" key={side}>
          <h3>{title}</h3>
          <label><span>{field}</span>
            <DecimalInput label={field + ", " + title.toLowerCase()} value={set[side].reps}
              onValue={n => patch(item => ({ ...item, [side]: { ...item[side], reps: n } }))} />
          </label>
          {!manual && <><span className="lbl">В запасе</span>
            <RirPicker label={"В запасе, " + title.toLowerCase()} value={set[side].rir}
              onChange={n => patch(item => ({ ...item, [side]: { ...item[side], rir: n } }))} />
          </>}
        </div>;
      }) : <>
        <label><span>{isTime ? "Секунды" : "Повторы"}</span>
          <DecimalInput label={isTime ? "Секунды" : "Повторы"} value={set.reps} onValue={n => patch(item => ({ ...item, reps: n }))} />
        </label>
        {!manual && <><span className="lbl">В запасе</span>
          <RirPicker value={set.rir} onChange={n => patch(item => ({ ...item, rir: n }))} />
        </>}
      </>}
    </fieldset>
  );
}

export function SessionDetailScreen({ sessionId }: { sessionId: string }) {
  const diary = useDiary();
  const nav = useNav();
  const original = diary.sessions.find(s => s.id === sessionId);
  const [draft, setDraft] = useState<Session | null>(null);
  const dialogue = useRef<HTMLDialogElement>(null);
  if (!original) return <TopBar title="Запись не найдена" onBack={nav.pop} />;
  const session = draft ?? original;

  function patchSet(slotId: string, index: number, recipe: (set: LoggedSet) => LoggedSet) {
    setDraft(current => !current ? null : ({
      ...current,
      exercises: current.exercises.map(log => log.slotId !== slotId ? log : {
        ...log, sets: log.sets.map((set, i) => i === index ? recipe(set) : set),
      }),
    }));
  }
  const cancelEdit = () => draft && draft !== original ? dialogue.current?.showModal() : setDraft(null);

  return (
    <div className="records">
      <TopBar title={session.workoutName} onBack={draft ? cancelEdit : nav.pop} action={
        !draft && <button type="button" className="text-btn" onClick={() => setDraft(original)}>Изменить</button>
      } />
      <p className="meta">
        {formatWhen(session.finishedAt ?? session.startedAt)} · {duration(session)} мин
        {session.deloadApplied && " · разгрузка"}
      </p>
      {!draft && <GymEffort session={session}/>}
      {session.note && <p className="records-note">{session.note}</p>}
      {draft && <p className="hint">Подходы можно исправить внутри упражнения. План не изменится.</p>}
      {session.exercises.map(log => (
        <details key={log.slotId} className="fold records-entry">
          <summary><span><strong>{log.name}</strong><small>{summary(log)}</small></span></summary>
          <div className={draft ? "records-edit" : "body"}>
            {draft ? log.sets.map((_, index) => (
              <SetEditor key={index} log={log} index={index} patch={recipe => patchSet(log.slotId, index, recipe)} />
            )) : <Results log={log} />}
          </div>
        </details>
      ))}
      {draft ? <div className="records-actions">
        <button type="button" className="btn-ghost" onClick={cancelEdit}>Отмена</button>
        <button type="button" className="btn-primary" onClick={() => {
          diary.saveEdited(draft);
          setDraft(null);
        }}>Сохранить правки</button>
      </div> : <button type="button" className="btn-danger records-confirm"
        onClick={() => dialogue.current?.showModal()}>Удалить тренировку</button>}
      <dialog className="pref-confirm" ref={dialogue} aria-labelledby="record-confirm-title">
        <h2 id="record-confirm-title">{draft ? "Отменить правки?" : "Удалить тренировку?"}</h2>
        <p>{draft ? "В записи останутся прежние значения." :
          "Запись за " + formatWhen(session.finishedAt ?? session.startedAt) + " исчезнет из истории и графиков. Отменить удаление нельзя."}</p>
        <div className="row">
          <button type="button" className="btn-ghost" onClick={() => dialogue.current?.close()}>
            {draft ? "Продолжить правки" : "Оставить"}
          </button>
          <button type="button" className="btn-danger" onClick={() => {
            dialogue.current?.close();
            if (draft) setDraft(null);
            else { diary.deleteSession(session.id); nav.pop(); }
          }}>{draft ? "Отменить правки" : "Удалить"}</button>
        </div>
      </dialog>
    </div>
  );
}
