import type { MuscleId } from "./types";
import { ANATOMY, type AnatomyPart } from "./anatomy-data";

const IDLE = "#5a5a64";
const PRIMARY = "#ff5a1f";
const SECONDARY = "#e0a078";
const SILHOUETTE = "#2c2c32";
const SKIN = "#3c3c44";
const HAIR = "#242428";
const GAP = "#16161a";

const STRUCTURAL = new Set(["head", "neck", "hands", "feet", "knees", "ankles"]);

/** Which of our muscle names light each drawn region. Front and back deltoids, forearms, and traps are separate shapes. */
export const OWNERS: Record<string, MuscleId[]> = {
  "chest:front": ["chest"],
  "deltoids:front": ["front-delt", "side-delt"],
  "deltoids:back": ["rear-delt", "side-delt", "rotator-cuff"],
  "biceps:front": ["biceps"],
  "triceps:front": ["triceps"],
  "triceps:back": ["triceps"],
  "forearm:front": ["forearm-flexors"],
  "forearm:back": ["forearm-extensors"],
  "abs:front": ["abs"],
  "obliques:front": ["obliques"],
  "adductors:front": ["adductors"],
  "adductors:back": ["adductors"],
  "quadriceps:front": ["quads"],
  "calves:front": ["calves"],
  "calves:back": ["calves"],
  "trapezius:front": ["traps", "rhomboids"],
  "trapezius:back": ["traps", "rhomboids"],
  "upper-back:back": ["lats"],
  "lower-back:back": ["erectors"],
  "gluteal:back": ["glutes", "abductors"],
  "tibialis:front": ["tibialis"],
  "hamstring:back": ["hamstrings"],
};

export const DRAWN_MUSCLES: MuscleId[] = Array.from(new Set(Object.values(OWNERS).flat()));

function tone(slug: string, view: "front" | "back", primary: MuscleId[], secondary: MuscleId[]): string {
  if (slug === "hair") return HAIR;
  if (STRUCTURAL.has(slug)) return SKIN;
  const owners = OWNERS[`${slug}:${view}`] ?? [];
  if (owners.some((id) => primary.includes(id))) return PRIMARY;
  if (owners.some((id) => secondary.includes(id))) return SECONDARY;
  return IDLE;
}

function Parts({
  parts,
  view,
  primary,
  secondary,
}: {
  parts: AnatomyPart[];
  view: "front" | "back";
  primary: MuscleId[];
  secondary: MuscleId[];
}) {
  return (
    <>
      {parts.map((part) => {
        const fill = tone(part.slug, view, primary, secondary);
        const muscle = !STRUCTURAL.has(part.slug) && part.slug !== "hair";
        return (
          <g key={`${view}-${part.slug}`}>
            {part.paths.map((d, index) => (
              <path
                key={index}
                d={d}
                fill={fill}
                stroke={muscle ? GAP : "none"}
                strokeWidth={muscle ? 1.6 : 0}
                strokeLinejoin="round"
              />
            ))}
          </g>
        );
      })}
    </>
  );
}

export function AnatomyMap({
  primary,
  secondary,
  labelled = true,
  title,
}: {
  primary: MuscleId[];
  secondary: MuscleId[];
  labelled?: boolean;
  title: string;
}) {
  return (
    <svg className="anatomy" viewBox="80 40 1280 1360" role="img" aria-label={title}>
      <title>{title}</title>
      <path d={ANATOMY.frontOutline} fill={SILHOUETTE} />
      <path d={ANATOMY.backOutline} fill={SILHOUETTE} />
      <Parts parts={ANATOMY.front} view="front" primary={primary} secondary={secondary} />
      <Parts parts={ANATOMY.back} view="back" primary={primary} secondary={secondary} />
      {labelled && (
        <>
          <text x="400" y="1380" textAnchor="middle" fill="#b7b7c2" fontSize="42">
            спереди
          </text>
          <text x="1040" y="1380" textAnchor="middle" fill="#b7b7c2" fontSize="42">
            сзади
          </text>
        </>
      )}
    </svg>
  );
}
