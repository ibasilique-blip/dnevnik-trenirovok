# UX audit

Phone viewport 390×844. The person using this is between sets, often one-handed, and the interface has to stay usable with ADHD: one thing in view, one primary action, nothing that does not change the next tap.

## What was overloaded

**Home.** A coach chip, a backup paragraph, the workout title, a preview of four exercises with orange number badges, a start button, then another start button on every workout, then a history list. Several status blocks could appear at once (unfinished session, deload). The primary action was not fixed in the thumb zone.

**Workout list.** Each exercise was a card: orange index, name, muscle figure, two to four chips (tag, left/right, video, trial), and a weight/rep grid. About two exercises fit on the screen. The map, the tag, and last-session text do not change which exercise you open.

**Set screen.** This is the screen that has to be obvious. It showed a superset chip row, a long title, the plan, last time, a technique button, weight, then for left/right a plain field (no stepper) and RIR, a note field, and “end workout”, with Done fixed over the note. The eye had no single place to land. Chips and the orange kicker repeated the accent that should belong to Done.

**Exercise detail.** Title, tag chips, the full muscle map, sibling-workout buttons, and the start of the technique were all in the first viewport. Technique, the thing you opened the screen for, began under the map.

**Chart.** Mode switches were filled pills, one of them orange, plus a blue second series on left/right. Explanatory sentences sat under the chart.

**Trial library.** An intro paragraph, a placement card, a muscle thumbnail, a suggestion, and two buttons per exercise.

**Settings.** Uppercase section labels, two large buttons (download and upload), and an install paragraph. Rest used the same small stepper as a secondary control.

## Rule for the redesign

During a set the screen shows only the exercise name, set N of M (with the superset mark, because that is which movement you are on), the target, large steppers, and Done. Rest replaces that view with the clock and one button, Дальше.

RIR stays on the set screen. It is not a status: the set cannot be saved without it, and it is the effort decision for that set. Label is one word, Запас. Selected value is white on black, not a second orange.

Hidden behind one tap (Ещё, or a disclosure on the detail screen): muscle map, technique, history, tag explanations, notes, video-for-the-coach, end workout, where else the same movement sits, trial keep/remove.

No decorative chips or filled badges. Index marks 1a/1b stay as text with a neutral connecting line, not orange dots. One orange: the bottom action (and the current tab). Numbers are the large type. Main screens have no paragraphs. Actions that confirm or destroy sit in the same bottom dock.

Optional technique video (`muted`, `autoplay`, `loop`, `playsInline`, `poster`) and an equipment image render on the detail screen only when `media.video` or `media.equipment` is set on that exercise in the catalog. Absent paths render nothing.
