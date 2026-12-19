import { slotLabel } from "../logic";
import { atStep, briefName, kg } from "../orientation";
import type { LiveAdvice } from "../live-advice";
import type { Session } from "../types";

export function LiveOffer({ session, advice, onReply, onUndo }: {
  session: Session;
  advice: LiveAdvice | null;
  onReply: (accept: boolean) => void;
  onUndo: () => void;
}) {
  const pause = session.livePause;
  const source = pause && atStep(session, pause.source);
  if (!source || !pause) return null;
  const { log } = source;
  const label = log.letter ? slotLabel(log) + " · " + briefName(log.name) : briefName(log.name);
  const different = atStep(session)?.log.slotId !== log.slotId;
  if (pause.applied) {
    const target = log.liveTarget;
    const what = pause.kind === "rest" ? "Отдых продлён на " + pause.added + " с"
      : pause.kind === "stop" ? "Упражнение завершено"
      : target?.weight != null ? (log.loadMode === "assisted" ? "Помощь " : "Сегодня ") + kg(target.weight)
      : "Цель на сегодня · " + target?.reps + (log.loadMode === "time" ? " с" : " повт.");
    return <div className="live-result">
      <span role="status">{(different || pause.kind === "stop") && <small>{label}</small>}{what}</span>
      <button type="button" className="minor live-undo" onClick={onUndo}>Отменить</button>
    </div>;
  }
  if (!advice) return null;
  const change = advice.kind === "weight" || advice.kind === "target";
  return <section className="live-offer" aria-label="После подхода">
    <div role="status">
      {(different || change) && <small>{different ? label : "На оставшиеся подходы"}</small>}
      <h2>{advice.title}</h2>
      <p>{advice.reason}</p>
      {advice.context && <small>{advice.context}</small>}
    </div>
    <div className="live-options">
      <button type="button" className="btn-ghost live-accept" onClick={() => onReply(true)}>{advice.action}</button>
      {advice.kind !== "keep" && <button type="button" className="minor live-dismiss" onClick={() => onReply(false)}>Без изменений</button>}
    </div>
  </section>;
}
