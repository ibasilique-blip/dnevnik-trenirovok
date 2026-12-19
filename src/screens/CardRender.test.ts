import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buildIndex, emptyFilters, entries, filterIndex, references } from "../directory";
import { createSession } from "../logic";
import { createSeedProgram } from "../seed";
import type { Program, Session } from "../types";
import { DetailScreen, ExerciseCard } from "./Detail";
import LibraryScreen from "./Library";
import { guideFor } from "../card-guide";
import { dose } from "./card-model";

const useDiary = vi.hoisted(() => vi.fn());
vi.mock("../store", () => ({ useDiary }));
vi.mock("../nav", () => ({ useNav: () => ({ pop: vi.fn(), push: vi.fn(), go: vi.fn() }) }));

function provide(program: Program, active: Session | null = null) {
  useDiary.mockReturnValue({ program, active, sessions: active ? [active] : [] });
}

const workoutCard = (slotId = "t2-2c") =>
  renderToStaticMarkup(createElement(DetailScreen, { workoutId: "w2", slotId }));
const catalogCard = (detail: string) =>
  renderToStaticMarkup(createElement(LibraryScreen, { detail }));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/(?:\s|&nbsp;)+/g, " ").trim();

describe("exercise cards in the diary", () => {
  it("renders the same staged demonstration from a workout and the catalog without changing the plan", () => {
    const program = createSeedProgram(1);
    const before = structuredClone(program);
    provide(program);
    const rdl = entries(program).find(item => item.contentKey === "rdl")!;
    for (const html of [workoutCard(), catalogCard(rdl.id)]) {
      expect(html).toMatch(/class="[^"]*\bec-card\b/);
      expect(text(html.match(/<h1\b[^>]*>.*?<\/h1>/s)?.[0] ?? "")).toBe(rdl.name);
      expect(html).toMatch(/<video\b|media\/rdl\/poster\.jpg/);
      expect(html).not.toMatch(/<video\b[^>]*autoplay/i);
      const visible = text(html);
      expect(visible).toContain("Черновик");
      expect(visible).toContain("Разбор техники");
      expect(visible).toMatch(/Старт.*Стопы на ширине таза.*Наклон.*Отведите таз назад.*Подъём.*Подайте таз вперёд/);
    }
    expect(program).toEqual(before);
  });

  it("reads the active exercise snapshot even if its program slot has changed", () => {
    const program = createSeedProgram(1);
    const slot = program.workouts.find(w => w.id === "w2")!.slots.find(s => s.contentKey === "rdl")!;
    Object.assign(slot, { sets: 4, weight: 52.5 });
    const active = createSession(program, "w2", "live", 2);
    Object.assign(slot, { sets: 5, weight: 60 });
    const before = structuredClone({ program, active });
    provide(program, active);
    const visible = text(workoutCard());
    expect(visible).toContain("4 подхода");
    expect(visible).toMatch(/52[,.]5 кг/);
    expect({ program, active }).toEqual(before);
  });

  it("shows deload targets from the workout preview without writing them into the base plan", () => {
    const program = createSeedProgram(1);
    program.deload = { sessionsLeft: 1, setFactor: 0.6, weightFactor: 0.9 };
    const before = structuredClone(program);
    provide(program);
    const visible = text(workoutCard());
    expect(visible).toContain("2 подхода");
    expect(visible).toContain("35 кг");
    expect(program).toEqual(before);
  });

  it("uses the catalog cue and equipment when there is no demonstration", () => {
    provide(createSeedProgram(1));
    const press = references.get("db:Barbell_Bench_Press_-_Medium_Grip")!;
    const html = catalogCard(press.id);
    const visible = text(html);
    expect(visible).toContain(press.cue);
    expect(visible).toContain(press.gear);
    expect(html).not.toMatch(/<video\b|Черновик/);
  });

  it("presents a pair of frames without video controls", () => {
    const program = createSeedProgram(1);
    provide(program);
    const press = entries(program).find(item => item.contentKey === "leg-press")!;
    const html = catalogCard(press.id);
    expect(html).toMatch(/<img\b[^>]*media\/leg-press\/start\.jpg/);
    expect(html).toMatch(/<img\b[^>]*media\/leg-press\/end\.jpg/);
    expect(html).not.toMatch(/<video\b|Позиция видео/);
  });

  it("keeps the instructions when a source video does not match the prescribed technique", () => {
    const program = createSeedProgram(1);
    provide(program);
    const hammer = entries(program).find(item => item.contentKey === "hammer-press")!;
    const html = catalogCard(hammer.id);
    expect(html).not.toMatch(/<video\b|media\/hammer-press\//);
    expect(text(html)).toContain("Разбор техники");
  });

  it("does not substitute another exercise when a slot no longer exists", () => {
    provide(createSeedProgram(1));
    const html = workoutCard("removed");
    expect(text(html)).toMatch(/нет|удал[её]н|не найден|недоступ/i);
    expect(html).not.toMatch(/<video\b|media\/rdl\//);
  });
});

describe("card coverage", () => {
  it("renders all 894 cards and matches the available demonstrations to the catalog filter", () => {
    const program = createSeedProgram(1);
    provide(program);
    const items = entries(program);
    const shows = filterIndex(buildIndex(items), { ...emptyFilters, view: "С показом" }, new Set());
    const showKeys = new Set(shows.map(entry => entry.contentKey));
    let clips = 0, pairs = 0, guided = 0;
    for (const entry of items) {
      const html = renderToStaticMarkup(createElement(ExerciseCard, { entry }));
      const key = entry.contentKey;
      const guide = guideFor(key);
      if (guide) {
        guided++;
        expect(guide.steps, key).toHaveLength(3);
        for (const cue of guide.steps) expect(text(html), key).toContain(cue);
      } else {
        expect(text(html), key).toContain(entry.cue.replace(/\s+/g, " ").trim());
      }
      if (guide?.timing) {
        clips++;
        const [bounds, positions] = guide.timing;
        positions.forEach((time, i) => {
          expect(bounds.filter(b => b <= time).length - 1, key).toBe(i);
        });
      }
      if (guide?.stills) pairs++;
      expect(html.includes("Черновик"), key).toBe(showKeys.has(key));
      expect(html.includes("ec-atlas-inline"), key).toBe(!showKeys.has(key));
    }
    expect([items.length, guided, clips, pairs, shows.length]).toEqual([894, 32, 6, 4, 10]);
  }, 15000);

  it("distinguishes timed, unilateral, assisted and weighted bodyweight prescriptions", () => {
    const sample = { sets: 1, repMin: 20, repMax: 30, repsAreMax: false, weight: 17.5, unilateral: true };
    const time = dose({ ...sample, loadMode: "time" });
    expect(time.label.replace(/\s/g, " ")).toBe("1 подход по 20–30 с на сторону");
    expect(time.load).toBe("");
    expect(dose({ ...sample, loadMode: "assisted" }).load.replace(/\s/g, " ")).toBe("помощь 17,5 кг");
    expect(dose({ ...sample, loadMode: "bodyweight" }).load.replace(/\s/g, " ")).toBe("+17,5 кг");
    expect(dose({ ...sample, loadMode: "weight", weight: null }).load).toBe("");
    expect(dose({ ...sample, loadMode: "bodyweight", repsAreMax: true }).label).toContain("до максимума");
  });
});
