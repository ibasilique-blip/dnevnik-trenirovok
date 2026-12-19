export type CoachTag = "increase" | "keep" | "consolidate";

export type LoadMode = "weight" | "assisted" | "bodyweight" | "time";

export type MuscleId =
  | "chest"
  | "front-delt"
  | "side-delt"
  | "rear-delt"
  | "rotator-cuff"
  | "biceps"
  | "triceps"
  | "forearm-flexors"
  | "forearm-extensors"
  | "lats"
  | "traps"
  | "rhomboids"
  | "erectors"
  | "abs"
  | "obliques"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "adductors"
  | "abductors"
  | "tibialis"
  | "calves";

export interface MuscleMap {
  primary: MuscleId[];
  secondary: MuscleId[];
}

export interface Technique {
  setup: string;
  steps: string[];
  breathing: string;
  mistakes: string[];
  cues: string[];
  variant: string;
}

export interface ExerciseSlot {
  id: string;
  contentKey: string | null;
  name: string;
  group: string;
  letter: string;
  sets: number;
  repMin: number;
  repMax: number;
  repsAreMax: boolean;
  loadMode: LoadMode;
  unilateral: boolean;
  weight: number | null;
  seedWeight: number | null;
  weightNote: string;
  increment: number;
  coachTag: CoachTag | null;
  seedTag: CoachTag | null;
  needsVideo: boolean;
  videoDone: boolean;
  trial: boolean;
  note: string;
  userNote: string;
  videoUrl: string;
  muscleOverride: MuscleMap | null;
  seedRepMin: number;
  seedRepMax: number;
  planEditedAt: number | null;
}

export interface Workout {
  id: string;
  name: string;
  slots: ExerciseSlot[];
}

export interface LibraryExercise {
  id: string;
  contentKey: string;
  name: string;
  blurb: string;
  sets: number;
  repMin: number;
  repMax: number;
  repsAreMax: boolean;
  loadMode: LoadMode;
  unilateral: boolean;
  weight: number | null;
  increment: number;
  suggestion: string;
}

export interface DeloadPlan {
  sessionsLeft: number;
  setFactor: number;
  weightFactor: number;
}

export interface Program {
  id: string;
  coachLabel: string;
  workouts: Workout[];
  library: LibraryExercise[];
  nextIndex: number;
  restSeconds: number;
  sound: boolean;
  vibrate: boolean;
  startedAt: number;
  lastDeloadAt: number | null;
  deloadSnoozeUntil: number | null;
  deload: DeloadPlan | null;
  hintDismissed: boolean;
}

export interface SideEntry {
  reps: number | null;
  rir: number | null;
}

export interface LoggedSet {
  weight: number | null;
  reps: number | null;
  rir: number | null;
  left: SideEntry;
  right: SideEntry;
}

export interface ExerciseLog {
  slotId: string;
  contentKey: string | null;
  name: string;
  group: string;
  letter: string;
  note: string;
  sets: LoggedSet[];
  /** Explicit confirmation for this exercise in this session; missing = unconfirmed. */
  techniqueStable?: boolean;
  manualWeightOverride?: boolean;
  /** Session-only. Keep the prescription and the planned queue intact. */
  liveAdjusted?: boolean;
  liveTarget?: { from: number; weight?: number; reps?: number };
  liveStopped?: number;
  liveBeforeStop?: boolean;
  livePrompt?: number;
  liveStopPrompt?: number;
  videoDone: boolean;
  repMin: number;
  repMax: number;
  repsAreMax: boolean;
  loadMode: LoadMode;
  unilateral: boolean;
  increment: number;
  plannedWeight: number | null;
  tagAfter: CoachTag | null;
  suggestReduce: boolean;
  suggestAddWeight: boolean;
  addWeightTo: number | null;
  reason: string;
  appliedWeight: number | null;
  appliedRepMin: number;
  appliedRepMax: number;
  minReps: number | null;
  missedBottom: boolean;
  usedWeight: number | null;
  deloadSkipped: boolean;
}

export interface QueueStep {
  slotId: string;
  setIndex: number;
}

export interface Session {
  id: string;
  workoutId: string;
  workoutName: string;
  status: "active" | "done";
  startedAt: number;
  finishedAt: number | null;
  note: string;
  cursor: number;
  reviewing: boolean;
  restUntil: number | null;
  /** Source is the completed queue position, even if another slot is next. */
  livePause?: {
    source: number;
    kind: "rest" | "weight" | "target" | "stop" | "keep";
    applied?: boolean;
    wasAdjusted?: boolean;
    deadline?: number;
    added?: number;
  };
  deloadApplied: boolean;
  queue: QueueStep[];
  exercises: ExerciseLog[];
}

export type SportKind = "squash" | "step" | "flexibility";

export interface SquashEvent {
  format: "tournament" | "club";
  /** One slot per completed match. null keeps an unknown duration distinct from an exact 20. */
  durations: (number | null)[];
}

export interface SportActivity {
  id: string;
  kind: SportKind;
  /** Local calendar day (YYYY-MM-DD), independent of the device's time zone. */
  date: string;
  minutes: number;
  rpe: number;
  note?: string;
  /** Squash only. When present, minutes is the resolved sum of playing time. */
  event?: SquashEvent;
}

export interface GymRating {
  kind: "gym";
  /** Reference to a completed Session. The date stays in the session. */
  id: string;
  minutes: number;
  rpe: number;
}

export type LoadEntry = SportActivity | GymRating;

export interface BackupFile {
  version: 1;
  exportedAt: string;
  program: Program;
  sessions: Session[];
  loadEntries?: LoadEntry[];
}

export const MUSCLE_LABELS: Record<MuscleId, string> = {
  chest: "Грудь",
  "front-delt": "Передняя дельта",
  "side-delt": "Средняя дельта",
  "rear-delt": "Задняя дельта",
  "rotator-cuff": "Вращатели плеча",
  biceps: "Бицепс",
  triceps: "Трицепс",
  "forearm-flexors": "Сгибатели предплечья",
  "forearm-extensors": "Разгибатели предплечья",
  lats: "Широчайшие",
  traps: "Трапеции",
  rhomboids: "Ромбовидные",
  erectors: "Разгибатели спины",
  abs: "Пресс",
  obliques: "Косые",
  glutes: "Ягодицы",
  quads: "Квадрицепс",
  hamstrings: "Бицепс бедра",
  adductors: "Приводящие",
  abductors: "Отводящие мышцы бедра",
  tibialis: "Передняя большеберцовая",
  calves: "Икры",
};

export const ALL_MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleId[];
