import type { LoadEntry, Session, SportKind, SquashEvent } from "./types";
import { isDayKey, matchStats } from "./load-data";

export const sportNames = {
  squash: "Сквош", step: "Степ", flexibility: "Гибкость", gym: "Зал",
} satisfies Record<SportKind | "gym", string>;
export const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

// Date inputs already represent civil days. Never parse them as midnight UTC.
// Noon also makes stepping over local daylight saving boundaries predictable.
export function localDay(at = Date.now()) {
  const d = new Date(at);
  return [String(d.getFullYear()).padStart(4, "0"), String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")].join("-");
}

export const noon = (date: string) => new Date(date + "T12:00:00");

export function shiftDay(date: string, amount: number) {
  const d = noon(date);
  d.setDate(d.getDate() + amount);
  return localDay(d.getTime());
}

export function monday(date: string) {
  return shiftDay(date, -((noon(date).getDay() + 6) % 7));
}

export interface LoadRow {
  kind: LoadEntry["kind"];
  id: string;
  date: string;
  minutes: number | null;
  rpe: number | null;
  note?: string;
  workoutName?: string;
  event?: SquashEvent;
}

type GymSession = Pick<Session, "id" | "status" | "startedAt" | "finishedAt" | "workoutName">;

export function loadRows(sessions: GymSession[], entries: LoadEntry[]): LoadRow[] {
  const gym = new Map(entries.filter(e => e.kind === "gym").map(e => [e.id, e]));
  const rows: LoadRow[] = entries.filter(e => e.kind !== "gym");
  for (const s of sessions) {
    if (s.status !== "done") continue;
    const at = s.finishedAt ?? s.startedAt;
    if (!Number.isFinite(at)) continue;
    const date = localDay(at);
    if (!isDayKey(date)) continue;
    const effort = gym.get(s.id);
    const elapsed = (at - s.startedAt) / 60000;
    const minutes = elapsed > 0 && elapsed <= 1440 ? Math.max(1, Math.round(elapsed)) : null;
    rows.push({
      id: s.id, kind: "gym", workoutName: s.workoutName, date,
      minutes: effort?.minutes ?? minutes, rpe: effort?.rpe ?? null,
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function units(row: LoadRow) {
  return row.rpe === null || row.minutes === null ? null : row.rpe * row.minutes;
}

export function totals(rows: LoadRow[]) {
  let points = 0, minutes = 0, rated = 0, missingMinutes = 0;
  let matches = 0, estimatedMatches = 0;
  for (const row of rows) {
    if (row.event) {
      const stats = matchStats(row.event);
      matches += stats.count;
      estimatedMatches += stats.estimated;
    }
    if (row.minutes == null) missingMinutes++;
    minutes += row.minutes ?? 0;
    const load = units(row);
    if (load != null) {
      points += load;
      rated++;
    }
  }
  return { count: rows.length, minutes, missingMinutes, rated, points: rated ? points : null, matches, estimatedMatches };
}

export function loadWeek(all: LoadRow[], anchor: string, today: string) {
  const start = monday(anchor);
  const end = shiftDay(start, 6);
  const previous = shiftDay(start, -1);
  const rows = all.filter(row => row.date >= start && row.date <= end && row.date <= today);
  const days = weekdays.map((label, index) => {
    const date = shiftDay(start, index);
    const daily = rows.filter(row => row.date === date);
    return { label, date, rows: daily, ...totals(daily) };
  });
  const kinds = Array.from(new Set(rows.map(row => row.kind)), kind => {
    const group = rows.filter(row => row.kind === kind);
    return { kind, rows: group, ...totals(group) };
  }).sort((a,b) => (b.points ?? 0) - (a.points ?? 0));
  return { start, end, rows, days, kinds, ...totals(rows),
    previousSunday: all.filter(row => row.date === previous && row.date <= today) };
}

export type LoadWeek = ReturnType<typeof loadWeek>;

export const HARD_RPE = 7;
// Planning prompts, not clinical thresholds. Use only recorded facts. A missing
// entry isn't evidence of rest and an unrated session is never considered easy.
export function loadTip(week: LoadWeek) {
  const hard = (r: LoadRow) => (r.rpe ?? 0) >= HARD_RPE;
  const dayLabel = (date: string) => noon(date).toLocaleDateString("ru-RU", { day:"numeric", month:"short" });
  const label = (row: LoadRow) => {
    const name = row.event?.format === "tournament" ? "турнир по сквошу" :
      row.event?.format === "club" ? "клубный день" : sportNames[row.kind].toLowerCase();
    return name + " (" + row.rpe + "/10)";
  };
  const heavyDays = week.days.map(day => day.rows.filter(hard));
  for (let i = 6; i >= 0; i--) {
    const [first, second] = heavyDays[i];
    if (!first) continue;
    if (second) {
      return { code:"double", title:"Тяжёлые занятия в один день",
        text: dayLabel(first.date) + " — " + label(first) + " и " + label(second) +
          ". Если расписание позволяет, разнеси их по разным дням." };
    }
    const prior = i ? heavyDays[i - 1][0] : week.previousSunday.find(hard);
    if (prior) {
      return { code:"adjacent", title:"Тяжёлые дни подряд",
        text: dayLabel(prior.date) + " — " + label(prior) + ", " + dayLabel(first.date) + " — " +
          label(first) + ". В следующий раз попробуй оставить между ними лёгкий день или отдых." };
    }
  }
  if (week.count > week.rated) {
    return { code:"partial", title:"Добавь оценку зала",
      text:"Сколько сил ушло на всю тренировку? Время из истории можно уточнить, если таймер шёл дольше." };
  }
  if (!week.count) {
    return { code:"empty", title:"На этой неделе пока нет записей",
      text:"Выбери занятие и оцени усилие. Тренировки из зала появятся здесь после завершения." };
  }
  const peak = week.days.reduce((a, b) => (b.points ?? 0) > (a.points ?? 0) ? b : a);
  if (week.count >= 3 && peak.points && week.points && peak.points / week.points >= 0.6) {
    return { code:"peak", title:"Основная нагрузка в один день",
      text: dayLabel(peak.date) + " — " + (week.estimatedMatches ? "около " : "") + Math.round(peak.points / week.points * 100) +
        "% от записанной нагрузки. " + (peak.count > 1
          ? "Попробуй перенести одно из занятий на менее плотный день."
          : "При похожем расписании оставь соседний день для более лёгкого занятия.") };
  }
  const latest = week.rows.find(hard);
  if (latest) {
    return { code:"hard", title:"Оставь место для отдыха",
      text: dayLabel(latest.date) + " — " + label(latest) +
        ". Если планируешь ещё одно тяжёлое занятие, попробуй оставить между ними лёгкий день." };
  }
  return { code:"even", title:"Оставь силы на главное",
    text:"Все оценки за неделю ниже " + HARD_RPE + "/10. Если впереди турнир по сквошу, заранее выбери, какой день рядом с ним сделать легче." };
}
