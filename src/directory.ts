import { musclesFor, mediaFor } from "./catalog";
import { libraryToSlot, nextGroupNumber } from "./logic";
import { createSeedProgram } from "./seed";
import { MUSCLE_LABELS, type LibraryExercise, type LoadMode, type MuscleId, type MuscleMap, type Program } from "./types";
import { offersShow } from "./card-guide";
import { rows } from "./exercise-data";

export type Row = [
  key: string, title: string, english: string, kind: string, gear: string, mode: LoadMode,
  sides: boolean, main: MuscleId[], secondary: MuscleId[], cue: string, synonyms: string
];

export interface Entry {
  id: string;
  contentKey: string;
  name: string;
  alias: string;
  gear: string;
  kind: string;
  map: MuscleMap;
  cue: string;
  mode: LoadMode;
  sides: boolean;
  preset?: LibraryExercise;
  trial: boolean;
  visual: boolean;
}

export const references = new Map<string, Entry>(rows.map(
  ([key, name, english, kind, gear, mode, sides, primary, secondary, cue, synonyms]) =>
    [key, { id: key, contentKey: key, name, alias: english + " " + synonyms, kind, gear, mode, sides,
      map: { primary, secondary }, cue, trial: false, visual: false }]
));

const aliases: Record<string, string> = {
  rdl: "rdl romanian deadlift становая", "ext-rot": "плечо external rotation",
  "dead-bug": "dead bug", pallof: "pallof press паллоф палоф", "side-plank": "side plank side bridge",
  "leg-ext": "разгибание ног leg extension", "leg-curl": "сгибание ног seated leg curls",
  pulldown: "тяга верхнего блока wide grip lat pulldown", gravitron: "противовес помощь assisted pull up",
  bulgarian: "болгарские выпады bulgarian split squat", "calf-stand": "подъем на носки standing calf raise",
  "incline-smith": "smith machine incline bench press", "reverse-crunch": "reverse crunch",
  "leg-press": "жим ногами leg press", hyper: "гиперэкстензия hyperextension",
  goblet: "goblet squat кубковый присед", "russian-twist": "russian twist повороты",
};

const originalGear: Record<string, string> = {};
for (const [gear, keys] of Object.entries({
  "Блок": "ext-rot row-upper y-raise cable-row-knee cable-fly-upper wrist-ext-cable pulldown pullover pallof",
  "Тренажёр": "hammer-press lever-row leg-ext leg-press lateral-raise calf-stand gravitron leg-curl",
  "Гантели": "neutral-row wrist-flex wrist-ext bulgarian goblet",
  "Смит": "incline-smith reverse-lunge", "Штанга": "rdl", "Медбол": "russian-twist",
  "Фитбол": "fitball-crunch", "Скамья": "copenhagen reverse-crunch hyper",
  "Без инвентаря": "dead-bug side-plank",
})) for (const key of keys.split(" ")) originalGear[key] = gear;

const seed = createSeedProgram(1);
const standard = [...new Map(seed.workouts.flatMap(w => w.slots.map(s => [s.contentKey, s] as const))).values()];

function original(item: LibraryExercise, trial: boolean): Entry {
  const { id, name, contentKey, loadMode: mode, unilateral: sides } = item;
  const media = mediaFor(contentKey);
  return { id, name, contentKey, mode, sides, preset: item, trial, kind: "Силовые", cue: item.blurb,
    gear: originalGear[contentKey] ?? "Другое", map: musclesFor({ contentKey, muscleOverride: null }),
    visual: !!(media?.video || media?.stills), alias: aliases[contentKey] ?? "" };
}

// The reference stays outside Program.library. Old backups keep their trial items and identifiers.
export function entries(program: Program): Entry[] {
  const byKey = new Map<string, Entry>();
  for (const item of program.library) byKey.set(item.contentKey, original(item, true));
  for (const item of seed.library) if (!byKey.has(item.contentKey)) byKey.set(item.contentKey, original(item, false));
  for (const s of standard) {
    if (!s.contentKey || byKey.has(s.contentKey)) continue;
    const { contentKey, name, sets, repMin, repMax, repsAreMax, loadMode, unilateral, increment } = s;
    byKey.set(contentKey, original({ id: "guide:" + contentKey, contentKey, name, sets, repMin, repMax,
      repsAreMax, loadMode, unilateral, increment, blurb: "", suggestion: "", weight: null }, false));
  }
  for (const item of references.values()) if (!byKey.has(item.contentKey)) byKey.set(item.contentKey, item);
  const trials = new Set(program.workouts.flatMap(w => w.slots.filter(s => s.trial).map(s => s.contentKey)));
  const result = [...byKey.values()].map(e => !e.trial && trials.has(e.contentKey) ? { ...e, trial: true } : e);
  // Show common lifts and examples from each new activity before the original collection.
  const featured = new Set([...references.keys()].slice(0, 10));
  return [...result.filter(e => featured.has(e.contentKey)), ...result.filter(e => !featured.has(e.contentKey))];
}

export const areas: Record<string, MuscleId[]> = {
  "Грудь": ["chest"], "Спина": ["lats", "traps", "rhomboids", "erectors"],
  "Плечи": ["front-delt", "side-delt", "rear-delt", "rotator-cuff"],
  "Бицепс": ["biceps"], "Трицепс": ["triceps"], "Предплечья": ["forearm-flexors", "forearm-extensors"],
  "Кор": ["abs", "obliques"], "Ягодицы": ["glutes", "abductors"], "Бёдра": ["quads", "hamstrings", "adductors", "abductors"],
  "Голени": ["calves", "tibialis"]
};

export const labelMuscles = (item: Entry) => item.map.primary.map(id => MUSCLE_LABELS[id]).join(", ");
export const normalize = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
export type Filters = { view: string; area: string; gear: string; kind: string; query: string };
export const emptyFilters: Filters = { view: "Все", area: "", gear: "", kind: "", query: "" };

export function buildIndex(items: Entry[]) {
  return items.map(item => {
    const groups = Object.keys(areas).filter(area => item.map.primary.some(id => areas[area].includes(id)));
    const name = normalize(item.name);
    const text = normalize([item.name, item.alias, item.gear, item.kind, labelMuscles(item), ...groups,
      item.gear === "Блок" ? "кроссовер" : "", item.kind === "Гибкость" ? "растяжка стретчинг" : ""].join(" "));
    return { item, groups, name, text, words: text.split(" ") };
  });
}

export function filterIndex(index: ReturnType<typeof buildIndex>, filters: Filters, planned: Set<string | null>) {
  const { view, area, gear, kind } = filters;
  const q = normalize(filters.query);
  const terms = q.split(" ").filter(Boolean);
  const result = index.filter(({ item, groups, words }) =>
    (view !== "В плане" || planned.has(item.contentKey)) &&
    (view !== "На пробу" || item.trial) && (view !== "С показом" || (item.visual && offersShow(item.contentKey))) &&
    (!area || groups.includes(area)) && (!gear || gear === item.gear) && (!kind || kind === item.kind) &&
    terms.every(term => words.some(word => word.startsWith(term))));
  if (q) {
    const rank = ({ name, text }: typeof result[number]) =>
      name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : text.includes(q) ? 3 : 4;
    result.sort((a, b) => rank(a) - rank(b));
  }
  return result.map(row => row.item);
}

export function canAdd(program: Program, workoutId: string, item: Entry, activeId?: string) {
  const w = program.workouts.find(w => w.id === workoutId);
  return !!w && workoutId !== activeId && !w.slots.some(s => s.contentKey === item.contentKey);
}

export type Prescription = { sets: number; min: number; max: number; weight: number | null; increment: number; maxOnly: boolean };
export function validPrescription(p: Prescription) {
  return Number.isInteger(p.sets) && p.sets >= 1 && p.sets <= 50 &&
    (p.maxOnly || (Number.isInteger(p.min) && Number.isInteger(p.max) && p.min > 0 && p.max >= p.min && p.max <= 86400)) &&
    (p.weight === null || (Number.isFinite(p.weight) && p.weight >= 0)) && Number.isFinite(p.increment) && p.increment > 0;
}

export function addTrial(program: Program, workoutId: string, item: Entry, p: Prescription, newId: string, activeId?: string): Program {
  if (!validPrescription(p) || !canAdd(program, workoutId, item, activeId)) return program;
  return { ...program, workouts: program.workouts.map(w => {
    if (w.id !== workoutId) return w;
    const slot = libraryToSlot({
      id: item.id, contentKey: item.contentKey, name: item.name, loadMode: item.mode, unilateral: item.sides,
      sets: p.sets, repMin: p.maxOnly ? 0 : p.min, repMax: p.maxOnly ? 0 : p.max, repsAreMax: p.maxOnly,
      weight: item.mode === "weight" || item.mode === "assisted" ? p.weight : null, increment: p.increment,
      blurb: "", suggestion: "",
    }, newId, nextGroupNumber(w.slots));
    if (references.has(item.contentKey)) slot.muscleOverride = structuredClone(item.map);
    return { ...w, slots: [...w.slots, slot] };
  }) };
}
