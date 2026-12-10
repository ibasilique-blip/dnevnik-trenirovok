import type { MuscleId } from "./types";

const IDLE = "#3c3c44";
const PRIMARY = "#ff5a1f";
const SECONDARY = "#d4895c";
const BASE = "#2a2a30";
const GAP = "#121214";

type Region = { id: MuscleId; d: string };

const front: Region[] = [
  { id: "quads", d: "M52 188 C40 196 36 242 42 294 C50 302 66 298 70 272 C76 232 74 200 66 190 C60 184 56 184 52 188 Z" },
  { id: "chest", d: "M64 76 C60 66 72 60 80 70 L80 114 C72 120 58 116 52 104 C48 92 52 82 64 76 Z" },
  { id: "abs", d: "M66 120 h12 a3 3 0 0 1 3 3 v11 a3 3 0 0 1 -3 3 h-12 a3 3 0 0 1 -3 -3 v-11 a3 3 0 0 1 3 -3 Z M66 142 h12 a3 3 0 0 1 3 3 v11 a3 3 0 0 1 -3 3 h-12 a3 3 0 0 1 -3 -3 v-11 a3 3 0 0 1 3 -3 Z M66 164 h12 a3 3 0 0 1 3 3 v10 a3 3 0 0 1 -3 3 h-12 a3 3 0 0 1 -3 -3 v-10 a3 3 0 0 1 3 -3 Z" },
  { id: "obliques", d: "M48 118 C40 130 40 158 50 174 L62 168 C58 150 58 130 56 120 Z" },
  { id: "front-delt", d: "M58 62 C44 64 36 76 40 94 C48 86 60 82 68 72 C72 66 66 60 58 62 Z" },
  { id: "side-delt", d: "M38 80 C24 88 22 110 34 124 C44 116 50 100 50 88 C50 80 44 76 38 80 Z" },
  { id: "biceps", d: "M36 120 C26 126 24 158 32 182 C40 186 48 172 48 150 C48 132 44 120 36 120 Z" },
  { id: "triceps", d: "M28 114 C18 122 18 150 28 170 C34 162 36 142 36 126 C36 118 32 114 28 114 Z" },
  { id: "forearm-flexors", d: "M32 186 C22 196 20 236 32 266 C40 270 46 250 46 218 C46 198 40 186 32 186 Z" },
  { id: "adductors", d: "M70 198 C78 214 80 252 76 290 C72 274 70 232 68 208 Z" },
  { id: "calves", d: "M46 312 C40 328 42 362 54 376 C62 370 64 344 58 322 C54 312 50 308 46 312 Z" },
];

const back: Region[] = [
  { id: "lats", d: "M54 126 C40 138 32 172 44 202 C56 210 70 192 74 166 C76 142 66 128 56 124 Z" },
  { id: "traps", d: "M80 58 C62 64 44 76 38 92 C52 100 66 110 80 116 L80 158 L66 148 C68 126 72 100 80 92 Z" },
  { id: "glutes", d: "M46 200 C34 210 34 248 52 260 C68 254 78 232 74 212 C70 200 58 194 46 200 Z" },
  { id: "hamstrings", d: "M46 264 C36 282 36 330 50 350 C64 344 72 312 68 278 C64 262 54 258 46 264 Z" },
  { id: "calves", d: "M44 352 C34 370 38 402 54 412 C68 404 70 376 60 358 C54 350 48 348 44 352 Z" },
  { id: "erectors", d: "M66 152 L80 152 L80 208 L62 204 C60 186 62 166 66 152 Z" },
  { id: "rhomboids", d: "M62 98 C52 106 50 130 60 142 L78 134 L78 102 Z" },
  { id: "rear-delt", d: "M46 70 C32 78 30 100 42 114 C54 106 58 88 52 74 Z" },
  { id: "side-delt", d: "M34 86 C22 96 22 118 34 128 C40 118 42 102 40 92 Z" },
  { id: "rotator-cuff", d: "M54 104 C46 112 48 132 62 140 C72 132 74 114 66 106 Z" },
  { id: "triceps", d: "M34 122 C22 132 22 168 34 188 C46 180 48 152 46 134 C44 124 40 120 34 122 Z" },
  { id: "forearm-extensors", d: "M32 194 C22 204 22 242 34 268 C44 260 46 228 42 202 Z" },
  { id: "obliques", d: "M40 152 C32 166 36 188 48 198 L56 186 C50 172 50 158 46 150 Z" },
  { id: "adductors", d: "M68 272 C76 292 74 326 64 342 L58 328 C64 308 64 286 66 272 Z" },
];

export const DRAWN_MUSCLES: MuscleId[] = Array.from(new Set([...front, ...back].map((r) => r.id)));

function tone(id: MuscleId, primary: MuscleId[], secondary: MuscleId[]): string {
  if (primary.includes(id)) return PRIMARY;
  if (secondary.includes(id)) return SECONDARY;
  return IDLE;
}

function Figure({
  ox,
  regions,
  primary,
  secondary,
}: {
  ox: number;
  regions: Region[];
  primary: MuscleId[];
  secondary: MuscleId[];
}) {
  return (
    <g>
      <ellipse cx={ox + 80} cy={32} rx={18} ry={20} fill={BASE} />
      <rect x={ox + 72} y={48} width={16} height={16} rx={6} fill={BASE} />
      <ellipse cx={ox + 36} cy={184} rx={11} ry={8} fill={BASE} />
      <ellipse cx={ox + 124} cy={184} rx={11} ry={8} fill={BASE} />
      <ellipse cx={ox + 56} cy={304} rx={13} ry={10} fill={BASE} />
      <ellipse cx={ox + 104} cy={304} rx={13} ry={10} fill={BASE} />
      <ellipse cx={ox + 62} cy={184} rx={14} ry={10} fill={BASE} />
      <ellipse cx={ox + 98} cy={184} rx={14} ry={10} fill={BASE} />
      {regions.map((region) => {
        const fill = tone(region.id, primary, secondary);
        return (
          <g key={`${ox}-${region.id}`}>
            <path d={region.d} transform={`translate(${ox} 0)`} fill={fill} stroke={GAP} strokeWidth={2} strokeLinejoin="round" />
            <path
              d={region.d}
              transform={`translate(${ox + 160} 0) scale(-1 1)`}
              fill={fill}
              stroke={GAP}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </g>
        );
      })}
      <ellipse cx={ox + 34} cy={268} rx={9} ry={8} fill={BASE} />
      <ellipse cx={ox + 126} cy={268} rx={9} ry={8} fill={BASE} />
      <ellipse cx={ox + 52} cy={386} rx={16} ry={8} fill={BASE} />
      <ellipse cx={ox + 108} cy={386} rx={16} ry={8} fill={BASE} />
    </g>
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
    <svg className="anatomy" viewBox="0 0 360 430" role="img" aria-label={title}>
      <title>{title}</title>
      <Figure ox={8} regions={front} primary={primary} secondary={secondary} />
      <Figure ox={192} regions={back} primary={primary} secondary={secondary} />
      {labelled && (
        <>
          <text x="88" y="422" textAnchor="middle" fill="#b7b7c2" fontSize="15">
            спереди
          </text>
          <text x="272" y="422" textAnchor="middle" fill="#b7b7c2" fontSize="15">
            сзади
          </text>
        </>
      )}
    </svg>
  );
}
