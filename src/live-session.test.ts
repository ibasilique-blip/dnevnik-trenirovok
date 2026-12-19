import { describe, expect, it } from "vitest";
import {
  blankSlot, completeLog, createSession, decisionForSessionLog, finishSessionWithHistory, parseBackup,
  plannedSetCount, priorFromLog, recomputeEditedSession, restoreSlotFromHistory, toBackup,
} from "./logic";
import {
  changeTimer, completeStep, correctPrevious, effectivePlan, endRest, neighbour, pendingAdvice,
  resetTarget, respond, skipped, undoPause, type LiveContext,
} from "./live-session";
import { atStep, recorded } from "./orientation";
import { createSeedProgram } from "./seed";
import type { ExerciseSlot, Session } from "./types";

const now = Date.UTC(2026, 10, 10, 14);
const deadline = now + 90_000;

function fixture(props: Partial<ExerciseSlot> = {}, superset = false) {
  const program = createSeedProgram(1);
  const workout = program.workouts[0];
  const slot: ExerciseSlot = {
    ...blankSlot("A", "1"), contentKey: "press", name: "Жим", weight: 40, seedWeight: 40,
    coachTag: "consolidate", seedTag: "consolidate", planEditedAt: null, ...props,
  };
  workout.slots = [slot];
  if (superset) workout.slots.push({ ...slot, id: "B", contentKey: "row", name: "Тяга", weight: 25 });
  program.restSeconds = 90;
  const ctx: LiveContext = { sessions: [], loadEntries: [], program };
  const start = (id = "active", at = now) => createSession(program, workout.id, id, at);
  return { ctx, slot, start };
}

// Only the data-entry helper fills actual results; the recommendation paths must leave them alone.
function fill(s: Session, reps: number, rir: number, right = reps) {
  const next = structuredClone(s);
  const { log, set } = atStep(next)!;
  if (log.unilateral) {
    set.left = { reps, rir };
    set.right = { reps: right, rir };
  } else Object.assign(set, { reps, rir });
  return next;
}

function logSet(s: Session, ctx: LiveContext, reps: number, rir: number, right = reps) {
  return completeStep(fill(s, reps, rir, right), s.cursor, ctx, now);
}

function reply(s: Session, ctx: LiveContext, accept = true, at = now) {
  const advice = pendingAdvice(s, ctx);
  if (!advice) throw new Error("Expected an actionable offer");
  return respond(s, ctx, advice, accept, at);
}

function restore(s: Session, ctx: LiveContext) {
  const backup = toBackup(ctx.program, [...ctx.sessions, s], ctx.loadEntries);
  const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data.sessions.at(-1)!;
}

describe("in-session decisions", () => {
  it("commits only complete sets once and rejects stale or modified decisions", () => {
    const { ctx, start, slot } = fixture();
    const s = start();
    expect(completeStep(s, 0, ctx, now)).toBe(s);
    const pause = logSet(s, ctx, 6, 0);
    expect(completeStep(pause, 0, ctx, now)).toBe(pause);
    expect(completeStep(pause, 1, ctx, now)).toBe(pause);
    const offer = pendingAdvice(pause, ctx)!;
    expect(respond(pause, ctx, { ...offer, value: 100 }, true, now)).toBe(pause);
    slot.planEditedAt = now + 1;
    expect(pendingAdvice(pause, ctx)).toBeNull();
    expect(respond(pause, ctx, offer, true, now)).toBe(pause);
  });

  it("recreates a pending offer from backup, applies once and undoes after a second restore", () => {
    const { ctx, start, slot } = fixture();
    const pause = restore(logSet(start(), ctx, 6, 0), ctx);
    const before = structuredClone(pause);
    expect(pause).toMatchObject({ cursor: 1, restUntil: deadline });
    expect(pendingAdvice(pause, ctx)).toMatchObject({ kind: "weight", value: 37.5 });
    const accepted = restore(reply(pause, ctx), ctx);
    expect(pause).toEqual(before);
    expect(accepted.exercises[0].sets.map(x => x.weight)).toEqual([40, 37.5, 37.5]);
    expect(accepted.exercises[0].sets[1].reps).toBeNull();
    expect(effectivePlan(accepted.exercises[0], 0).plannedWeight).toBe(40);
    expect(effectivePlan(accepted.exercises[0], 1).plannedWeight).toBe(37.5);
    expect(accepted.exercises[0].plannedWeight).toBe(40);
    expect(slot.weight).toBe(40);
    expect(respond(accepted, ctx, pendingAdvice(pause, ctx)!, true, now)).toBe(accepted);
    const undone = undoPause(accepted);
    expect(undone.exercises[0].sets).toEqual(before.exercises[0].sets);
    expect(undone.exercises[0].liveAdjusted).toBeFalsy();
    expect(undone.restUntil).toBe(deadline);
    expect(pendingAdvice(undone, ctx)).toBeNull();
    expect(undoPause(undone)).toBe(undone);
  });

  it.each(["decline", "skip", "accept"])("suppresses another routine suggestion after %s", action => {
    const { ctx, start } = fixture();
    const first = logSet(start(), ctx, 8, 0);
    const pause = action === "skip" ? first : reply(first, ctx, action === "accept");
    if (action !== "accept") expect(pause.restUntil).toBe(deadline);
    const resumed = restore(endRest(pause), ctx);
    const second = logSet(resumed, ctx, 5, 1);
    expect(second.exercises[0].sets.map(x => x.weight)).toEqual([40, 40, 40]);
    expect(pendingAdvice(second, ctx)).toBeNull();
    expect(!!second.exercises[0].liveAdjusted).toBe(action === "accept");
  });

  it("applies more assistance only to the remaining sets of its own superset member", () => {
    const { ctx, start } = fixture({ loadMode: "assisted", weight: 30, increment: 5 }, true);
    const s = start();
    const pause = reply(logSet(s, ctx, 6, 0), ctx);
    expect(atStep(pause)!.log.slotId).toBe("B");
    expect(pause.exercises[1]).toEqual(s.exercises[1]);
    expect(pause.exercises[0].sets.map(x => x.weight)).toEqual([30, 35, 35]);
    const again = endRest(logSet(endRest(pause), ctx, 10, 2));
    expect(atStep(again)!.set.weight).toBe(35);
    expect(again.queue).toEqual(s.queue);
  });

  it("never overwrites a pre-existing entry or a manually changed upcoming weight", () => {
    const { ctx, start } = fixture();
    for (const changed of [{ reps: 9 }, { rir: 0 }, { weight: 45 }]) {
      const s = start();
      Object.assign(s.exercises[0].sets[2], changed);
      const pause = logSet(s, ctx, 6, 0);
      expect(pendingAdvice(pause, ctx)).toBeNull();
      expect(pause.exercises[0].sets[2]).toMatchObject(changed);
    }
  });

  it("resets unused targets, then protects actual values after a partial or completed entry", () => {
    const { ctx, start } = fixture();
    const second = endRest(reply(logSet(start(), ctx, 6, 0), ctx));
    const untouched = resetTarget(second, "A").exercises[0];
    expect(untouched.liveAdjusted).toBeFalsy();
    expect(untouched.sets[1].weight).toBe(40);
    const edited = structuredClone(second);
    edited.exercises[0].sets[1].weight = 32.5;
    expect(resetTarget(edited, "A").exercises[0].sets[1].weight).toBe(32.5);
    const draft = fill(second, 9, 2);
    const third = endRest(completeStep(draft, 1, ctx, now));
    draft.exercises[0].sets[1].rir = null;
    for (const state of [draft, third]) {
      const log = resetTarget(state, "A").exercises[0];
      expect(log.liveAdjusted).toBe(true);
      expect(log.liveTarget).toBeUndefined();
      expect(log.sets[1]).toEqual(state.exercises[0].sets[1]);
      expect(log.sets[2].weight).toBe(40);
    }
  });

  it("changes seconds for today without inventing actual time or weight", () => {
    const { ctx, start } = fixture({ loadMode: "time", weight: null, repMin: 30, repMax: 45 });
    const pause = reply(logSet(start(), ctx, 24, 1), ctx);
    const log = pause.exercises[0];
    expect(effectivePlan(log, 1)).toMatchObject({ repMin: 24, repMax: 24, plannedWeight: null });
    expect(log).toMatchObject({ repMin: 30, repMax: 45 });
    expect(log.sets[1]).toMatchObject({ reps: null, weight: null, rir: null });
    expect(undoPause(pause).exercises[0].liveTarget).toBeUndefined();
  });

  it("keeps manual drills usable without reserve and applies no strength decision", () => {
    const { ctx, start, slot } = fixture({ contentKey: "db:manual:drill", sets: 2 });
    let s = start();
    for (let i = 0; i < 2; i++) {
      s.exercises[0].sets[i].reps = 4;
      s = completeStep(s, i, ctx, now);
      expect(pendingAdvice(s, ctx)).toBeNull();
      if (i === 0) s = endRest(s);
    }
    expect(s.reviewing).toBe(true);
    expect(recorded(s)).toBe(2);
    const saved = finishSessionWithHistory(s, ctx.program, [], []);
    expect(saved.session.exercises[0].tagAfter).toBeNull();
    expect(saved.program.workouts[0].slots[0]).toEqual(slot);
  });

  it("keeps an accepted deload pause local and consumes only the planned deload session", () => {
    const { ctx, start, slot } = fixture();
    ctx.program.deload = { setFactor: 0.6, weightFactor: 0.9, sessionsLeft: 1 };
    const first = logSet(start(), ctx, 6, 0);
    expect(pendingAdvice(first, ctx)?.kind).toBe("rest");
    const second = logSet(endRest(reply(first, ctx)), ctx, 12, 4);
    expect(second.reviewing).toBe(true);
    expect(second.exercises[0].sets.map(set => set.weight)).toEqual([35, 35]);
    const saved = finishSessionWithHistory(second, ctx.program, [], [], now + 1000);
    expect(saved.program.workouts[0].slots[0]).toEqual(slot);
    expect(saved.program.deload).toBeNull();
    expect(saved.program.lastDeloadAt).toBe(now + 1000);
    expect(saved.session.exercises[0].tagAfter).toBeNull();
  });

  it("does not penalize the normal progression when the advice was to keep the current plan", () => {
    const { ctx, start } = fixture();
    const first = logSet(start(), ctx, 14, 4);
    expect(pendingAdvice(first, ctx)?.kind).toBe("keep");
    const second = logSet(endRest(reply(first, ctx)), ctx, 12, 3);
    const last = logSet(endRest(second), ctx, 12, 2);
    last.exercises[0].techniqueStable = true;
    const saved = finishSessionWithHistory(last, ctx.program, [], []);
    expect(saved.session.exercises[0].liveAdjusted).toBeFalsy();
    expect(priorFromLog(saved.session.exercises[0]).qualified).toBe(true);
    expect(saved.program.workouts[0].slots[0].weight).toBe(40);
  });

  it("re-evaluates a corrected source set instead of retaining its previous decision", () => {
    const { ctx, start } = fixture();
    const pause = reply(logSet(start(), ctx, 6, 0), ctx);
    for (const s of [pause, endRest(pause)]) {
      const back = correctPrevious(s);
      expect(back).toMatchObject({ cursor: 0, restUntil: null });
      expect(back.exercises[0].sets[1].weight).toBe(40);
      expect(back.exercises[0].liveAdjusted).toBeFalsy();
      expect(pendingAdvice(logSet(back, ctx, 10, 2), ctx)).toBeNull();
      expect(pendingAdvice(logSet(back, ctx, 8, 0), ctx)?.kind).toBe("rest");
    }
  });
});

describe("one rest timer", () => {
  it.each([now + 15_000, deadline + 60_000])("adds time to the active or expired deadline at %d", at => {
    const { ctx, start } = fixture();
    const pause = logSet(start(), ctx, 8, 0);
    const extra = reply(pause, ctx, true, at);
    expect(extra.restUntil).toBe(Math.max(at, deadline) + 30_000);
    expect(undoPause(restore(extra, ctx)).restUntil).toBe(deadline);
    expect(ctx.program.restSeconds).toBe(90);
  });

  it("a manual timer adjustment resolves a pending rest offer only", () => {
    const { ctx, start } = fixture();
    const pause = changeTimer(logSet(start(), ctx, 8, 0), -15, now);
    expect(pause.restUntil).toBe(deadline - 15_000);
    expect(pendingAdvice(pause, ctx)).toBeNull();
    const weight = changeTimer(logSet(start(), ctx, 6, 0), 30, now);
    expect(pendingAdvice(weight, ctx)?.kind).toBe("weight");
    expect(undoPause(reply(weight, ctx)).restUntil).toBe(deadline + 30_000);
    expect(changeTimer(start(), 30, now).restUntil).toBeNull();
  });

  it("undo removes only the accepted extension, keeping a subsequent manual timer edit", () => {
    const { ctx, start } = fixture();
    const extra = reply(logSet(start(), ctx, 8, 0), ctx);
    const manual = changeTimer(extra, -15, now);
    expect(manual.restUntil).toBe(deadline + 15_000);
    const undone = undoPause(manual);
    expect(undone.restUntil).toBe(deadline - 15_000);
    expect(undone.exercises[0].liveAdjusted).toBeFalsy();
  });
});

describe("ending one exercise", () => {
  it("allows one escalation, opens review and can restore the original queue and pause", () => {
    const { ctx, start } = fixture();
    const first = reply(logSet(start(), ctx, 6, 0), ctx);
    const second = logSet(endRest(first), ctx, 5, 0);
    expect(pendingAdvice(second, ctx)?.kind).toBe("stop");
    const stopped = restore(reply(second, ctx), ctx);
    expect(stopped.reviewing).toBe(true);
    expect(stopped.restUntil).toBeNull();
    expect(recorded(stopped)).toBe(2);
    expect(plannedSetCount(stopped, "A")).toBe(3);
    expect(completeLog(stopped, stopped.exercises[0])).toBe(false);
    expect(stopped.queue).toEqual(first.queue);
    const undo = undoPause(stopped);
    expect(undo).toMatchObject({ cursor: 2, reviewing: false, restUntil: deadline });
    expect(undo.exercises[0].liveAdjusted).toBe(true);
    expect(undo.exercises[0].sets[2].weight).toBe(37.5);
    expect(skipped(undo, 2)).toBe(false);
  });

  it("skips only the stopped slot, both forwards and backwards, and never marks it done", () => {
    const { ctx, start } = fixture({}, true);
    const first = reply(logSet(start(), ctx, 6, 0), ctx, false);
    const b1 = logSet(endRest(first), ctx, 10, 2);
    const second = logSet(endRest(b1), ctx, 6, 0);
    const stopped = reply(second, ctx);
    expect(stopped.cursor).toBe(3);
    expect(skipped(stopped, 4)).toBe(true);
    expect(neighbour(stopped, 1)).toBe(5);
    expect(neighbour(stopped, -1, 5)).toBe(3);
    expect(undoPause(stopped).exercises[0].liveAdjusted).toBeFalsy();
    const correcting = correctPrevious(endRest(stopped));
    expect(correcting.cursor).toBe(2);
    expect(correcting.exercises[0].liveAdjusted).toBeFalsy();
    expect(skipped(correcting, 4)).toBe(false);
    const b2 = logSet(endRest(stopped), ctx, 10, 2);
    expect(b2.cursor).toBe(5);
    expect(correctPrevious(b2).cursor).toBe(3);
    const done = logSet(endRest(b2), ctx, 10, 2);
    expect(done.reviewing).toBe(true);
    expect(recorded(done)).toBe(5);
    expect(done.queue).toEqual(first.queue);
    expect(completeLog(done, done.exercises[0])).toBe(false);
    expect(completeLog(done, done.exercises[1])).toBe(true);
    const saved = finishSessionWithHistory(done, ctx.program, [], []).session;
    expect(saved.exercises[0].tagAfter).toBeNull();
    expect(saved.exercises[1].tagAfter).not.toBeNull();
  });

  it("does not repeat a declined stop on every subsequent miss", () => {
    const { ctx, start } = fixture({ sets: 4 });
    const first = endRest(logSet(start(), ctx, 6, 0));
    const second = reply(logSet(first, ctx, 6, 0), ctx, false);
    const third = logSet(endRest(second), ctx, 5, 0);
    expect(pendingAdvice(third, ctx)).toBeNull();
    expect(skipped(third, 3)).toBe(false);
  });
});

describe("original double progression", () => {
  it("blocks an otherwise qualifying adjusted session, edits and overrides, then requires two fresh successes", () => {
    const { ctx, start, slot } = fixture({ unilateral: true });
    function success(id: string, at: number) {
      const session = start(id, at);
      const log = session.exercises[0];
      log.techniqueStable = true;
      for (const set of log.sets) {
        set.left = { reps: 12, rir: 2 };
        set.right = { reps: 12, rir: 2 };
      }
      return session;
    }
    const old = finishSessionWithHistory(success("old", now - 10), ctx.program, [], [], now - 9).session;
    ctx.sessions.push(old);
    const first = reply(logSet(start(), ctx, 12, 2, 14), ctx);
    const second = logSet(endRest(first), ctx, 12, 2);
    const current = logSet(endRest(second), ctx, 12, 2);
    const log = current.exercises[0];
    log.techniqueStable = true;
    expect(completeLog(current, log)).toBe(true);
    expect(priorFromLog({ ...log, liveAdjusted: undefined, liveTarget: undefined }).qualified).toBe(true);
    expect(priorFromLog(log).qualified).toBe(false);
    expect(decisionForSessionLog(current, log, ctx.sessions, ctx.program).nextWeight).toBe(40);
    const saved = finishSessionWithHistory(current, ctx.program, ctx.sessions, [{ slotId: "A", weight: 60 }], now + 1);
    expect(saved.program.workouts[0].slots[0]).toEqual(slot);
    expect(saved.session.exercises[0]).toMatchObject({ tagAfter: null, appliedWeight: 40, liveAdjusted: true });
    expect(saved.session.livePause).toBeUndefined();
    const history = [...ctx.sessions, saved.session];
    const draft = structuredClone(saved.session);
    draft.exercises[0].sets[0].right.reps = 12;
    const edit = recomputeEditedSession(draft, history, saved.program);
    expect(edit.program).toEqual(saved.program);
    expect(edit.session.exercises[0].liveAdjusted).toBe(true);
    expect(priorFromLog(edit.session.exercises[0]).qualified).toBe(false);
    expect(restoreSlotFromHistory(slot, [edit.session])).toEqual(slot);
    const later = finishSessionWithHistory(success("later", now + 2), saved.program, history, [], now + 3);
    expect(later.program.workouts[0].slots[0].weight).toBe(40);
    const last = finishSessionWithHistory(success("last", now + 4), later.program, [...history, later.session], [], now + 5);
    expect(last.program.workouts[0].slots[0].weight).toBe(42.5);
  });

  it("keeps the actual mixed-weight history and protects a trainer edit during the pause", () => {
    const { ctx, start, slot } = fixture();
    const first = reply(logSet(start(), ctx, 6, 0), ctx);
    const second = logSet(endRest(first), ctx, 10, 2);
    const done = logSet(endRest(second), ctx, 10, 2);
    Object.assign(slot, { planEditedAt: now + 1, weight: 35, coachTag: "keep" });
    const saved = finishSessionWithHistory(done, ctx.program, [], [], now + 2);
    expect(saved.program.workouts[0].slots[0]).toEqual(slot);
    expect(saved.session.exercises[0].sets.map(x => x.weight)).toEqual([40, 37.5, 37.5]);
    expect(saved.session.exercises[0].plannedWeight).toBe(40);
    expect(createSession(saved.program, done.workoutId, "new").exercises[0].plannedWeight).toBe(35);
  });
});

describe("portable session metadata", () => {
  it("accepts legacy copies and rejects malformed temporary state before restoring", () => {
    const { ctx, start } = fixture();
    const original = start();
    const copy = (s: Session) => parseBackup(JSON.parse(JSON.stringify(toBackup(ctx.program,[s]))));
    expect(copy(original).ok).toBe(true);
    const changed = reply(logSet(original, ctx, 6, 0), ctx);
    expect(copy(changed).ok).toBe(true);
    for (const patch of [{ liveAdjusted: false }, { liveStopped: -1 }, { livePrompt: 99 },
      { liveTarget: { from: 1, weight: -30 } }, { liveTarget: { from: 1, reps: 2.5 } }]) {
      const edited = structuredClone(changed);
      Object.assign(edited.exercises[0], patch);
      expect(copy(edited).ok).toBe(false);
    }
    changed.livePause!.source = 99;
    expect(copy(changed).ok).toBe(false);
  });
});
