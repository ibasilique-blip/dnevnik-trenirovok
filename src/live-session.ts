import { analyseSet, type LiveAdvice, type WellnessContext } from "./live-advice";
import { atStep, setProblem } from "./orientation";
import type { ExerciseLog, LoadEntry, LoggedSet, Program, Session } from "./types";

export interface LiveContext {
  sessions: Session[];
  loadEntries: LoadEntry[];
  program: Program;
  wellness?: WellnessContext;
}

function update(s: Session, id: string, edit: (log: ExerciseLog) => ExerciseLog): Session {
  return { ...s, exercises: s.exercises.map(l => l.slotId === id ? edit(l) : l) };
}

export function skipped(s: Session, i: number) {
  const item = atStep(s, i);
  return !!item && item.log.liveStopped != null && item.step.setIndex >= item.log.liveStopped;
}

// Don't remove planned steps. The summary and progression still need the original denominator.
export function neighbour(s: Session, dir: 1 | -1, source = s.cursor) {
  let i = source + dir;
  while (i >= 0 && i < s.queue.length && skipped(s, i)) i += dir;
  return i;
}

export function effectivePlan(log: ExerciseLog, index: number): ExerciseLog {
  const t = log.liveTarget;
  if (!t || index < t.from) return log;
  return { ...log, plannedWeight: t.weight ?? log.plannedWeight,
    ...(t.reps != null && { repMin: t.reps, repMax: t.reps, repsAreMax: false }) };
}

function untouched(set: LoggedSet) {
  return [set, set.left, set.right].every(v => v.reps == null && v.rir == null);
}

function recommendation(s: Session, i: number, ctx: LiveContext) {
  const item = atStep(s, i);
  if (!item || item.log.liveStopped != null) return null;
  const advice = analyseSet(s, i, ctx.sessions, ctx.loadEntries, ctx.program, ctx.wellness);
  if (!advice) return null;
  const { log, step } = item;
  // One ordinary prompt per exercise. Only a new decision to stop may interrupt again.
  if (log.liveStopPrompt != null || (log.livePrompt != null && advice.kind !== "stop")) return null;
  const remaining = log.sets.slice(step.setIndex + 1);
  if (!remaining.length || remaining.some(set => !untouched(set))) return null;
  if (advice.kind === "weight" && remaining.some(set => set.weight !== log.plannedWeight)) return null;
  return advice;
}

export function completeStep(s: Session, source: number, ctx: LiveContext, now: number): Session {
  const item = atStep(s);
  if (s.status !== "active" || s.cursor !== source || s.reviewing || s.restUntil != null ||
      !item || skipped(s, source) || setProblem(item.log, item.set)) return s;
  const advice = recommendation(s, source, ctx);
  const next = neighbour(s, 1);
  const last = next >= s.queue.length;
  return { ...s, cursor: last ? source : next, reviewing: last,
    restUntil: last ? null : now + ctx.program.restSeconds * 1000,
    livePause: !last && advice ? { source, kind: advice.kind } : undefined };
}

// Re-derive the offer after restore or an edit. No actionable text or executable values from imports.
export function pendingAdvice(s: Session, ctx: LiveContext) {
  const p = s.livePause;
  if (s.status !== "active" || s.reviewing || s.restUntil == null || !p || p.applied ||
      p.source !== neighbour(s, -1)) return null;
  const advice = recommendation(s, p.source, ctx);
  return advice?.kind === p.kind ? advice : null;
}

export function respond(s: Session, ctx: LiveContext, expected: LiveAdvice, accept: boolean, now: number): Session {
  const p = s.livePause;
  if (!p || p.applied || s.restUntil == null) return s;
  const actual = pendingAdvice(s, ctx);
  if (!actual || actual.kind !== expected.kind || actual.value !== expected.value) return s;
  const { log, step } = atStep(s, p.source)!;
  const { kind, value } = actual;
  const from = step.setIndex + 1;
  const seen = kind === "stop" ? { liveStopPrompt: step.setIndex } : { livePrompt: step.setIndex };
  const next = update(s, log.slotId, l => ({ ...l, ...seen }));
  if (!accept || kind === "keep") return { ...next, livePause: undefined };
  const change = { ...p, applied: true, wasAdjusted: !!log.liveAdjusted, deadline: s.restUntil };
  const applied = update(next, log.slotId, l => ({ ...l, liveAdjusted: true }));
  if (kind === "stop") {
    const stopped = update(applied, log.slotId, l => ({ ...l, liveStopped: from, liveBeforeStop: log.liveAdjusted }));
    const i = neighbour(stopped, 1, p.source);
    const end = i >= s.queue.length;
    return { ...stopped, livePause: change, reviewing: end, cursor: end ? p.source : i,
      restUntil: end ? null : s.restUntil };
  }
  if (value == null || !Number.isFinite(value) || value < 0) return s;
  if (kind === "rest") {
    return { ...applied, livePause: { ...change, added: value },
      restUntil: Math.max(now, s.restUntil) + value * 1000 };
  }
  return update({ ...applied, livePause: change }, log.slotId, l => ({
    ...l, liveTarget: kind === "weight" ? { from, weight: value } : { from, reps: value },
    sets: l.sets.map((set, i) => i < from || kind !== "weight" ? set : { ...set, weight: value }),
  }));
}

// A later reset only affects untouched sets. Never rewrite an entered result or revive a qualification.
export function resetTarget(s: Session, slotId: string) {
  return update(s, slotId, log => {
    const t = log.liveTarget;
    if (!t) return log;
    const used = log.sets.slice(t.from).some(set => !untouched(set));
    return { ...log, liveAdjusted: used || log.liveStopped != null || undefined, liveTarget: undefined,
      sets: log.sets.map((set, i) => i >= t.from && t.weight != null && set.weight === t.weight && untouched(set)
        ? { ...set, weight: log.plannedWeight } : set) };
  });
}

export function undoPause(s: Session): Session {
  const p = s.livePause;
  const item = p && atStep(s, p.source);
  if (s.status !== "active" || !p?.applied || !item) return s;
  const id = item.log.slotId;
  const target = p.kind === "weight" || p.kind === "target";
  const clean = update(target ? resetTarget(s, id) : s, id, l => ({
    ...l, liveAdjusted: p.wasAdjusted || undefined, liveStopped: undefined, liveBeforeStop: undefined,
  }));
  return { ...clean, livePause: undefined, reviewing: false, cursor: neighbour(clean, 1, p.source),
    restUntil: p.kind === "rest" || s.reviewing ? p.deadline ?? null : s.restUntil };
}

export function endRest(s: Session): Session {
  const p = s.livePause;
  const item = p && atStep(s, p.source);
  const seen = item && p && !p.applied ? update(s, item.log.slotId, l => ({ ...l,
    ...(p.kind === "stop" ? { liveStopPrompt: item.step.setIndex } : { livePrompt: item.step.setIndex }),
  })) : s;
  return { ...seen, restUntil: null, livePause: undefined };
}

export function changeTimer(s: Session, seconds: number, now: number): Session {
  if (s.restUntil == null) return s;
  const p = s.livePause;
  // A manual timer choice supersedes an unresolved rest suggestion.
  const shifted = (until: number) => Math.max(now, Math.max(until, now) + seconds * 1000);
  if (p?.kind === "rest" && p.applied && p.deadline != null) {
    return { ...s, restUntil: shifted(s.restUntil), livePause: { ...p, deadline: shifted(p.deadline) } };
  }
  const current = p?.kind === "rest" ? endRest(s) : s;
  return { ...current, restUntil: shifted(s.restUntil) };
}

export function correctPrevious(s: Session): Session {
  const old = undoPause(s);
  const cursor = neighbour(old, -1);
  const item = atStep(old, cursor);
  if (!item) return s;
  const { log, step } = item;
  const index = step.setIndex;
  // Revisiting the source invalidates its decisions, never other slots of the superset.
  const clean = log.liveTarget?.from === index + 1 ? resetTarget(old, log.slotId) : old;
  const result = update(clean, log.slotId, l => ({
    ...l, livePrompt: l.livePrompt === index ? undefined : l.livePrompt,
    liveStopPrompt: l.liveStopPrompt === index ? undefined : l.liveStopPrompt,
    ...(l.liveStopped === index + 1 && { liveStopped: undefined, liveAdjusted: l.liveBeforeStop, liveBeforeStop: undefined }),
  }));
  return { ...result, cursor, restUntil: null, reviewing: false, livePause: undefined };
}
