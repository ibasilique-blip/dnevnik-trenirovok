import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { blankSlot, completeLog, createSession, performanceSets } from "../logic";
import * as parts from "../parts";
import { createSeedProgram } from "../seed";
import type { ExerciseSlot, Session } from "../types";
import { SessionScreen } from "./Session";

const useDiary = vi.hoisted(() => vi.fn());
vi.mock("../store", () => ({ useDiary }));
vi.mock("../nav", () => ({ useNav: () => ({}) }));
afterEach(() => { vi.restoreAllMocks(); });

function start(slot: Partial<ExerciseSlot>) {
  const program = createSeedProgram(1);
  const workout = program.workouts[0];
  workout.slots = [{ ...blankSlot("test", "1"), sets: 1, planEditedAt: null, ...slot }];
  const diary = {
    active: createSession(program, workout.id, "current", 2),
    program,
    sessions: [],
    patchActive(recipe: (session: Session) => Session) { this.active = recipe(this.active); },
  };
  useDiary.mockReturnValue(diary);
  return diary;
}

const render = () => renderToStaticMarkup(createElement(SessionScreen));
const renderSides = () => render().match(/<fieldset\b[^>]*>.*?<\/fieldset>/g) ?? [];

// An aria-label or a placeholder alone would let the original bug pass.
function labeledInput(html: string, caption: string, name = caption) {
  const input = html.match(/<input\b[^>]*>/g)?.find(tag => tag.includes(`aria-label="${name}"`));
  const id = input?.match(/\bid="([^"]+)"/)?.[1];
  expect(id, name).toBeTruthy();
  const label = html.match(/<label\b[^>]*>.*?<\/label>/g)?.find(tag => tag.includes(`for="${id}"`));
  expect(label).toContain(`>${caption}<`);
  return { id, input };
}

describe("set entry", () => {
  it.each([["weight", "Повторы"], ["time", "Секунды"]] as const)(
    "labels each side and shows its own values in %s mode", (loadMode, caption) => {
      const diary = start({ loadMode, unilateral: true, weight: loadMode === "weight" ? 10 : null });
      const set = diary.active.exercises[0].sets[0];
      set.left = { reps: 12, rir: 0 };
      set.right = { reps: 15, rir: 4 };
      const sides = renderSides();
      expect(sides).toHaveLength(2);
      const ids = ["Левая", "Правая"].map((side, index) => {
        const html = sides[index];
        expect(html).toMatch(new RegExp(`<legend[^>]*>.*?${side}.*?</legend>`));
        const { id, input } = labeledInput(html, caption, `${side}: ${caption.toLowerCase()}`);
        expect(input).toContain(`value="${index === 0 ? 12 : 15}"`);
        expect(html).toContain(">Запас<");
        expect(html).toContain(`aria-label="Запас, ${side}"`);
        expect(html.match(/<button[^>]*aria-pressed="true"[^>]*><span>(.*?)<\/span><\/button>/)?.[1]).toBe(index === 0 ? "0" : "4+");
        return id;
      });
      expect(ids[0]).not.toBe(ids[1]);
      expect(sides[0]).toContain(loadMode === "time" ? "На 3 с меньше" : "На 3 повт. меньше");
      expect(sides[1]).not.toContain("меньше</span>");
    },
  );

  it("keeps assistance, repetitions and reserve distinct for a single entry", () => {
    start({ loadMode: "assisted", weight: 12.5 });
    const html = render();
    expect(labeledInput(html, "Помощь, кг", "Помощь").input).toContain('value="12,5"');
    labeledInput(html, "Повторы");
    expect(html.match(/>Запас</g)).toHaveLength(1);
  });

  it("keeps reserve for timed strength work without a weight field", () => {
    start({ loadMode: "time", contentKey: "plank" });
    const html = render();
    labeledInput(html, "Секунды");
    expect(html.match(/<input\b/g)).toHaveLength(1);
    expect(html).toContain(">Запас<");
  });

  it("compares results, never reserve, and updates the side with the lower value", () => {
    const diary = start({ loadMode: "bodyweight", unilateral: true });
    const set = diary.active.exercises[0].sets[0];
    set.left = { reps: 10, rir: 0 };
    set.right = { reps: 10, rir: 4 };
    expect(render()).not.toContain("меньше</span>");
    set.right.reps = 9;
    const [, right] = renderSides();
    expect(right).toContain("На 1 повт. меньше");
  });

  it.each([
    ["court-t", "time", false],
    ["90_90_Hamstring", "time", true],
    ["Lateral_Box_Jump", "bodyweight", false],
    ["Single-Leg_Lateral_Hop", "bodyweight", true],
    ["Overhead_Slam", "weight", false],
    ["Supine_One-Arm_Overhead_Throw", "weight", true],
  ] as const)("labels manual drill %s without asking for reserve", (key, loadMode, unilateral) => {
    start({ contentKey: `db:manual:${key}`, loadMode, unilateral });
    const html = render();
    const caption = loadMode === "time" ? "Секунды" : "Повторы";
    expect(html.match(new RegExp(`>${caption}<`, "g")) ?? []).toHaveLength(unilateral ? 2 : 1);
    expect(html.match(/<input\b/g) ?? []).toHaveLength((unilateral ? 2 : 1) + (loadMode === "weight" ? 1 : 0));
    expect(html).not.toMatch(/Запас|aria-pressed=/);
  });

  it("writes to the correct side, clears technique confirmation and leaves the prior state intact", () => {
    const diary = start({ unilateral: true, weight: 10 });
    const prior = diary.active;
    prior.exercises[0].techniqueStable = true;
    const before = structuredClone(prior);
    const fields = vi.spyOn(parts, "DecimalInput");
    const pickers = vi.spyOn(parts, "RirPicker");
    render();
    for (const [side, reps, rir] of [["Левая", 8, 3], ["Правая", 12, 1]] as const) {
      fields.mock.calls.find(([p]) => p.label.startsWith(side))![0].onValue(reps);
      pickers.mock.calls.find(([p]) => p.label === `Запас, ${side}`)![0].onChange(rir);
    }
    const log = diary.active.exercises[0];
    expect(prior).toEqual(before);
    expect(log.techniqueStable).toBe(false);
    expect(log.sets[0]).toEqual({
      weight: 10, reps: null, rir: null, left: { reps: 8, rir: 3 }, right: { reps: 12, rir: 1 },
    });
    expect(completeLog(diary.active, log)).toBe(true);
    expect(performanceSets(log)).toEqual([{ weight: 10, reps: 8, rir: 1 }]);
  });
});
