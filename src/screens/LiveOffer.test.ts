import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createSeedProgram } from "../seed";
import { blankSlot, createSession } from "../logic";
import { completeStep, pendingAdvice, respond } from "../live-session";
import { LiveOffer } from "./LiveOffer";

function fixture(reps: number, rir: number) {
  const program = createSeedProgram(1);
  const slots = ["Жим", "Тяга"].map((name,i) => ({
    ...blankSlot("slot"+i, "1"), name, weight: 40, planEditedAt: null, letter: i ? "b" : "a",
  }));
  program.workouts[0].slots = slots;
  const input = createSession(program, program.workouts[0].id, "current", 10);
  Object.assign(input.exercises[0].sets[0], { reps, rir });
  const ctx = { program, sessions: [], loadEntries: [] };
  const pause = completeStep(input, 0, ctx, 100);
  const html = (session = pause) => renderToStaticMarkup(createElement(LiveOffer, {
    session, advice: pendingAdvice(session, ctx), onReply: () => {}, onUndo: () => {},
  }));
  const reply = (yes: boolean) => respond(pause, ctx, pendingAdvice(pause, ctx)!, yes, 101);
  return { html, reply };
}

describe("one quiet recommendation", () => {
  it("renders nothing during an ordinary rest", () => {
    expect(fixture(10, 2).html()).toBe("");
  });
  it("names the source superset member, offers a choice and then just one undo", () => {
    const { html, reply } = fixture(6, 0);
    const card = html();
    expect(card).toContain("1a · Жим");
    expect(card).not.toContain("Тяга");
    expect(card).toContain("Взять 37,5 кг");
    expect(card).toContain("Без изменений");
    expect(card.match(/<button/g)).toHaveLength(2);
    expect(html(reply(false))).toBe("");
    const receipt = html(reply(true));
    expect(receipt).toContain("Отменить");
    expect(receipt.match(/<button/g)).toHaveLength(1);
  });
  it("does not present a false choice between identical actions on easy sets", () => {
    const { html, reply } = fixture(14, 4);
    expect(html()).toContain("По плану");
    expect(html().match(/<button/g)).toHaveLength(1);
    expect(html(reply(true))).toBe("");
  });
});

it("shows today's load when resuming while keeping the original plan visible", async () => {
  const { vi } = await import("vitest");
  const { reply } = fixture(6, 0);
  const pause = reply(true);
  // Make the next round of A the active step after B has been recorded.
  const active = { ...pause, restUntil: null, livePause: undefined, cursor: 2 };
  Object.assign(active.exercises[1].sets[0], { reps: 10, rir: 2 });
  const program = createSeedProgram(1);
  program.workouts[0].slots = active.exercises.map(l => ({
    ...blankSlot(l.slotId,"1"), name: l.name, letter:l.letter, weight:40, planEditedAt:null,
  }));
  vi.doMock("../store", () => ({useDiary: () => ({active, program, sessions:[active], loadEntries:[]})}));
  vi.doMock("../nav", () => ({useNav: () => ({route:{name:"home"}})}));
  try {
    const { HomeScreen } = await import("./Home");
    const html = renderToStaticMarkup(createElement(HomeScreen));
    expect(html).toContain("Сегодня · 37,5 кг");
    expect(html).toContain("40 кг");
    expect(html).toContain("2 из 6 подходов");
  } finally {
    vi.doUnmock("../store");
    vi.doUnmock("../nav");
  }
});
