// Paths are relative to public/. Notes and technique_pass from the source manifest are omitted on purpose.
export interface TechniqueAsset {
  video?: string;
  poster?: string;
  stills?: [string, string];
  equipment?: string;
  equipmentName?: string;
}

export const TECHNIQUE_MEDIA: Record<string, TechniqueAsset> = {
  "hammer-press": { video: "media/hammer-press/loop.mp4", poster: "media/hammer-press/poster.jpg", equipment: "media/equipment/chest-press-machine.jpg", equipmentName: "Хаммер" },
  "row-upper": { video: "media/row-upper/loop.mp4", poster: "media/row-upper/poster.jpg", equipment: "media/equipment/bench-dumbbells.jpg", equipmentName: "Скамья и гантели" },
  "rdl": { video: "media/rdl/loop.mp4", poster: "media/rdl/poster.jpg", equipment: "media/equipment/barbell.jpg", equipmentName: "Штанга" },
  "leg-ext": { video: "media/leg-ext/loop.mp4", poster: "media/leg-ext/poster.jpg", equipment: "media/equipment/leg-extension-machine.jpg", equipmentName: "Разгибание ног" },
  "incline-smith": { video: "media/incline-smith/loop.mp4", poster: "media/incline-smith/poster.jpg", equipment: "media/equipment/smith-machine.jpg", equipmentName: "Машина Смита" },
  "pullover": { video: "media/pullover/loop.mp4", poster: "media/pullover/poster.jpg", equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "pallof": { video: "media/pallof/loop.mp4", poster: "media/pallof/poster.jpg", equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "y-raise": { video: "media/y-raise/loop.mp4", poster: "media/y-raise/poster.jpg", equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "cable-row-knee": { video: "media/cable-row-knee/loop.mp4", poster: "media/cable-row-knee/poster.jpg", equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "reverse-lunge": { video: "media/reverse-lunge/loop.mp4", poster: "media/reverse-lunge/poster.jpg", equipment: "media/equipment/smith-machine.jpg", equipmentName: "Машина Смита" },
  "neutral-row": { video: "media/neutral-row/loop.mp4", poster: "media/neutral-row/poster.jpg", equipment: "media/equipment/bench-dumbbells.jpg", equipmentName: "Скамья и гантели" },
  "lateral-raise": { video: "media/lateral-raise/loop.mp4", poster: "media/lateral-raise/poster.jpg", equipment: "media/equipment/lateral-raise-machine.jpg", equipmentName: "Махи" },
  "leg-curl": { video: "media/leg-curl/loop.mp4", poster: "media/leg-curl/poster.jpg", equipment: "media/equipment/leg-curl-machine.jpg", equipmentName: "Сгибание ног" },
  "dead-bug": { video: "media/dead-bug/loop.mp4", poster: "media/dead-bug/poster.jpg", equipment: "media/equipment/exercise-mat.jpg", equipmentName: "Коврик" },
  "goblet": { video: "media/goblet/loop.mp4", poster: "media/goblet/poster.jpg", equipment: "media/equipment/dumbbell.jpg", equipmentName: "Гантель" },
  "bulgarian": { video: "media/bulgarian/loop.mp4", poster: "media/bulgarian/poster.jpg", equipment: "media/equipment/bench-dumbbells.jpg", equipmentName: "Скамья и гантели" },
  "ext-rot": { stills: ["media/ext-rot/start.jpg", "media/ext-rot/end.jpg"], equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "cable-fly-upper": { stills: ["media/cable-fly-upper/start.jpg", "media/cable-fly-upper/end.jpg"], equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "russian-twist": { stills: ["media/russian-twist/start.jpg", "media/russian-twist/end.jpg"], equipment: "media/equipment/medicine-ball.jpg", equipmentName: "Медбол" },
  "pulldown": { stills: ["media/pulldown/start.jpg", "media/pulldown/end.jpg"], equipment: "media/equipment/lat-pulldown.jpg", equipmentName: "Верхний блок" },
  "fitball-crunch": { stills: ["media/fitball-crunch/start.jpg", "media/fitball-crunch/end.jpg"], equipment: "media/equipment/fitball.jpg", equipmentName: "Фитбол" },
  "leg-press": { stills: ["media/leg-press/start.jpg", "media/leg-press/end.jpg"], equipment: "media/equipment/leg-press.jpg", equipmentName: "Жим ногами" },
  "side-plank": { stills: ["media/side-plank/start.jpg", "media/side-plank/end.jpg"], equipment: "media/equipment/exercise-mat.jpg", equipmentName: "Коврик" },
  "copenhagen": { stills: ["media/copenhagen/start.jpg", "media/copenhagen/end.jpg"], equipment: "media/equipment/flat-bench.jpg", equipmentName: "Скамья" },
  "gravitron": { stills: ["media/gravitron/start.jpg", "media/gravitron/end.jpg"], equipment: "media/equipment/gravitron.jpg", equipmentName: "Гравитрон" },
  "wrist-flex": { equipment: "media/equipment/bench-dumbbells.jpg", equipmentName: "Скамья и гантели" },
  "wrist-ext": { equipment: "media/equipment/bench-dumbbells.jpg", equipmentName: "Скамья и гантели" },
  "wrist-ext-cable": { equipment: "media/equipment/cable.jpg", equipmentName: "Кроссовер" },
  "hyper": { equipment: "media/equipment/hyperextension-bench.jpg", equipmentName: "Гиперэкстензия" },
  "lever-row": { equipment: "media/equipment/lever-row-machine.jpg", equipmentName: "Рычажная тяга" },
  "calf-stand": { equipment: "media/equipment/calf-raise-machine.jpg", equipmentName: "Подъём на носки" },
  "reverse-crunch": { equipment: "media/equipment/flat-bench.jpg", equipmentName: "Скамья" },
};
