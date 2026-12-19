import { loadRows, noon, shiftDay, sportNames, type LoadRow } from "../load-week";
import type { Session, LoadEntry, Program } from "../types";
import { period, type PeriodMode, type PeriodReport } from "./period";
import { strength, type StrengthReport, type ExerciseTrend } from "./strength";

/** Future local signals can be joined by civil date without changing diary backups. */
export interface DatedObservation {
  day: string;
  source: string;
  measure: "sleep" | "wellbeing" | "muscle-fatigue";
  value: number;
  unit: string;
  muscle?: string;
}

export interface Dataset {
  sessions: Session[];
  entries: LoadEntry[];
  program: Program;
  today: string;
}

export const short = (d: string) => noon(d).toLocaleDateString("ru-RU", {day:"numeric", month:"short"}).replace(/\.$/,"");
export const number = (value: number) => value.toLocaleString("ru-RU", {maximumFractionDigits:2});
export function range(start:string, end:string) {
  if (start === end) return short(end);
  const left = start.slice(0,7) === end.slice(0,7) ? noon(start).getDate() :
    short(start) + (start.slice(0,4) !== end.slice(0,4) ? " " + start.slice(0,4) : "");
  return left + "–" + short(end);
}
export const rowId = (r:Pick<LoadRow,"kind"|"id">) => r.kind + ":" + r.id;
const gym = (id:string) => "gym:" + id;

export interface Finding {
  topic:"Итоги" | "Прогресс" | "Внимание" | "Дальше";
  text:string;
  detail:string;
  ids:string[];
  slotId?:string;
}
function exerciseFact(ex:ExerciseTrend) {
  const [a,b] = ex.points.slice(-2);
  if (!a || !b) return ex.reason;
  if (a.weight !== null && b.weight !== null && a.weight !== b.weight) {
    return (ex.mode === "assisted" ? "помощь " : "") + number(a.weight) + " → " + number(b.weight) + " кг";
  }
  const unit = ex.mode === "time" ? " с" : " повт.";
  return number(a.reps) + " → " + number(b.reps) + unit +
    (b.weight != null && b.weight > 0 ? (ex.mode === "assisted" ? " с помощью " : " при ") + number(b.weight) + " кг" : "");
}

export function summarize(report: PeriodReport, body: StrengthReport, rows:LoadRow[]):Finding[] {
  const {current:c} = report;
  const list:Finding[] = [];
  const put = (topic:Finding["topic"], text:string, detail:string, refs:LoadRow[], ex?:ExerciseTrend) =>
    list.push({topic,text,detail,ids:[...new Set([...refs.map(rowId), ...(ex?.evidence ?? []).map(gym)])], slotId:ex?.slotId});
  const gymRows = c.rows.filter(r=>r.kind === "gym");
  const previous = rows.find(r=>r.date < c.start);
  const priorGym = rows.find(r=>r.kind==="gym" && r.date<c.start);
  const compareIds = new Set(body.exercises.flatMap(x=>x.evidence));
  const comparisonRows=rows.filter(r=>r.kind==="gym" && compareIds.has(r.id));
  const gap = priorGym && previous && gymRows.length && previous.date <= shiftDay(c.rows.at(-1)!.date,-15)
    && !body.exercises.some(x=>x.points.length>1);
  const tournaments = c.rows.filter(r=>r.event?.format === "tournament");
  const first = c.kinds.filter(k=>k.points!=null).sort((a,b)=>(b.points??0)-(a.points??0))[0];
  const approx = c.estimatedMatches ? "≈ " : "";
  const window = range(c.start,c.end);
  const deload = !!gymRows.length && body.plan.deloads === gymRows.length;
  if (!c.count) {
    put("Итоги","Нет записанных занятий",window + ". Пустой день не обязательно был днём отдыха.",[]);
    put("Дальше","Проверь, все ли занятия внесены","Если был перерыв, оставь период пустым. После новых записей отчёт обновится.",[]);
    return list;
  }
  if (gap && previous) put("Итоги","Первая запись после паузы в дневнике",
    "Между " + short(previous.date) + " и " + short(c.rows.at(-1)!.date) + " нет записей за две недели или дольше. Причина неизвестна.",[previous,...c.rows]);
  else if (tournaments.length>1) put("Итоги","Турниров по сквошу за период — " + tournaments.length,
    "Матчи одного турнира учитываем как одно занятие. Время на корте складывается по матчам.",tournaments);
  else if(deload) put("Итоги","В зале была разгрузка","Все силовые за период отмечены как разгрузочные. В недельную нагрузку они входят по своему усилию.", gymRows);
  else if(c.rated < c.count) put("Итоги","Есть оценка у " + c.rated + " из " + c.count + " занятий",
    "Итог нагрузки неполный. Длительность показываем для всех записей, где она известна.",c.rows);
  else if (c.count===1) put("Итоги",sportNames[c.rows[0].kind]+" · одно занятие","За "+window+" в дневнике одна запись.",c.rows);
  else if(first && c.points) put("Итоги",sportNames[first.kind] + " · " + approx + Math.round(first.points! / c.points * 100) + "% нагрузки",
    "Доля направления с наибольшей суммой за " + window + ". " + number(first.points!) + " из " + number(c.points) + " усл. ед." +
    (c.estimatedMatches ? " Время части матчей оценено." : ""),c.rows);
  const xs=body.exercises;
  const up=xs.find(x=>x.status==="up" && x.record) ?? xs.find(x=>x.status==="up");
  const low=xs.find(x=>x.status==="decline") ?? xs.find(x=>x.status==="down");
  const plateau=xs.find(x=>x.status==="plateau");
  const bad=low?.status==="decline"?low:plateau??low;
  const enough=xs.some(x=>!["insufficient","deload"].includes(x.status));
  if(up && !gap) put("Прогресс",up.name + " · " + exerciseFact(up),up.reason,[],up);
  else if (gymRows.length) put("Прогресс",deload ? "Разгрузку оцениваем отдельно" : gap ? "Собираем данные после паузы" :
    enough ? "Роста в последних сравнениях нет" : "Пока мало сопоставимых подходов",
    deload ? "Более лёгкое задание не означает снижения результата." :
    gap ? "Сравнивать первые результаты после паузы с прежним темпом рано." :
    "Учитываем режим, план, полноту подходов и подтверждение техники. Результаты по упражнениям доступны в разделе «Силовые».",gap && previous ? [previous,...gymRows] : [...comparisonRows,...gymRows]);
  else put("Прогресс","Нет силовых за период","Другие занятия входят в нагрузку. Рост рабочих результатов по ним оценивать нельзя.",c.rows);
  const missing=c.rows.filter(r=>r.rpe == null || r.minutes == null);
  const estimates=c.rows.filter(r=>r.event?.durations.includes(null));
  const heavy=c.rows.filter(r=>c.heavyDates.includes(r.date));
  if (missing.length) put("Внимание","В нагрузке есть пропуски","Не хватает оценки усилия или времени. Сравнение сумм скрыто.",missing);
  else if(bad && !gap) put("Внимание",bad.name + " · " + (bad!==plateau ? bad.status==="decline" ? "устойчивое снижение" : "результат ниже" : "возможное плато"),
    bad.reason.replace(/\.$/,"") + ". По этим записям нельзя определить причину.",[],bad);
  else if (c.heavyRun>=2) put("Внимание","Тяжёлых дней подряд — " + c.heavyRun,
    "В каждый из этих дней было занятие с высокой оценкой усилия. Это характеристика расписания.",heavy);
  else if (estimates.length) put("Внимание","Часть времени на корте оценена","Матчей без точного времени — " + c.estimatedMatches + ". Итог приблизительный.",estimates);
  else if (c.count===1) put("Внимание","Пока только одно занятие","По одной записи трудно судить о распределении нагрузки. Дни без записей не обязательно были выходными.",c.rows);
  else if(c.peakDate && c.peakShare!==null) put("Внимание","Пик " + short(c.peakDate) + " · " + approx + Math.round(c.peakShare*100) + "% нагрузки",
    "Доля самого нагруженного дня в сумме за период. Концентрация сама по себе не доказывает утомление.",c.rows);
  if (missing.length) put("Дальше","Добавь недостающие оценки","Если помнишь усилие за всё занятие, укажи его в календаре нагрузки. Неизвестные оценки оставь пустыми.",missing);
  else if(gap || deload) put("Дальше","Сверь следующую тренировку с планом","Отметь запас и технику в первом обычном занятии. Сравнение появится, когда накопятся сопоставимые результаты.",gap && previous ? [previous,...gymRows] : gymRows);
  else if (low && low===bad) put("Дальше","Проверь, повторится ли спад","Сравни упражнение «" + low.name + "» при том же задании и запасе. Сверь занятия накануне в разделе «Связи».",[],low);
  else if (plateau) put("Дальше","Сравни запас при том же задании","При одинаковом числе повторов посмотри, меняется ли RIR. Подтверди технику, если она оставалась стабильной.",[],plateau);
  else if(estimates.length) put("Дальше","Уточни длительность матчей","Если время сохранилось, замени расчётные минуты фактическими. Достаточно уточнить только известные матчи.",estimates);
  else if(c.heavyRun>=2) put("Дальше","Сравни результат после более лёгкого дня","Если такой день есть в расписании, посмотри, как пройдёт следующее одинаковое упражнение. Один случай ещё не показывает закономерность.",heavy);
  else if(up) put("Дальше","Проверь, закрепился ли результат","На следующем таком же занятии отметь RIR и стабильность техники. Рабочий вес по-прежнему задаёт программа.",[],up);
  else put("Дальше",gymRows.length?"Запиши запас и отметь технику":"Сверь с записями зала",
    gymRows.length?"Для сравнения нужны полные подходы при сопоставимом задании.":"Для анализа связей нужны повторные силовые тренировки с теми же упражнениями.",
    gymRows.length?gymRows:c.rows);
  return list;
}

// No raw notes, prompts or model calls. An adapter could consume this object later.
export function buildReport(data:Dataset, mode:PeriodMode, anchor:string) {
  const rows=loadRows(data.sessions,data.entries).filter(row=>row.date<=data.today);
  const periods=period(rows,mode,anchor,data.today);
  const {start,end}=periods.current;
  const body=strength(data.sessions,start,end,data.program);
  const findings=summarize(periods,body,rows);
  const facts={version:1 as const,mode,start,end, findings,
    periods:[periods.current,periods.previous].map(({start,end,count,rated,minutes,points,estimatedMatches,missingMinutes,heavyRun,emptyDays,peakShare})=>
      ({start,end,count,rated,minutes,points,estimatedMatches,missingMinutes,heavyRun,emptyDays,peakShare})),
    delta:periods.delta, plan:body.plan,
    exercises:body.exercises.map(({slotId,status,record,evidence})=>({slotId,status,record,evidence}))};
  return {rows,periods,body,findings,facts};
}
export type Report = ReturnType<typeof buildReport>;
