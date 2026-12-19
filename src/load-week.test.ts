import { describe, expect, it } from "vitest";
import { createSession, finishSessionWithHistory } from "./logic";
import { createSeedProgram } from "./seed";
import { loadRows, loadTip, loadWeek, localDay, monday, shiftDay, totals, units } from "./load-week";
import { removeLoadEntry, saveLoadEntry } from "./load-data";
import type { LoadEntry, Session, SportActivity, SportKind } from "./types";

const sun = "2026-12-20";
const mon = "2026-12-14";
const day = (n: number) => shiftDay(mon, n);
const workout = (id: string, startedAt: number, finishedAt: number | null, status: Session["status"] = "done") =>
  ({ id, startedAt, finishedAt, status, workoutName: "Тренировка 1" });
const gym = workout("a", new Date(2026,11,14,17).getTime(), new Date(2026,11,14,18).getTime());
const rated: LoadEntry = { id:"a", kind:"gym", minutes:55, rpe:6 };
function sport(n: number, rpe = 4, minutes = 45, kind: SportKind = "squash"): SportActivity {
  return { id:kind + n, kind, date:day(n), minutes, rpe };
}

describe("local calendar", () => {
  it("uses local calendar dates, even around midnight", () => {
    expect(localDay(new Date(2026,11,14,0,1).getTime())).toBe(mon);
    expect(localDay(new Date(2026,11,13,23,59).getTime())).toBe(day(-1));
    expect(monday(mon)).toBe(mon);
    expect(monday(sun)).toBe(mon);
    expect(monday(day(7))).toBe(day(7));
  });

  it.each([["2027-01-01", "2026-12-28", "2027-01-03"], ["2024-02-29","2024-02-26","2024-03-03"],
    ["2026-03-08","2026-03-02","2026-03-08"], ["2026-11-01","2026-10-26","2026-11-01"]])(
    "covers all seven days around %s", (anchor, start, end) => {
      const week = loadWeek([],anchor,end);
      expect(week.start).toBe(start);
      expect(week.end).toBe(end);
      expect(new Set(week.days.map(d => d.date)).size).toBe(7);
      expect(shiftDay(shiftDay(end,1),-1)).toBe(end);
      expect(monday(shiftDay(end,1))).toBe(shiftDay(end,1));
    });

  it("counts overnight gym visits once, on the finish date used in History", () => {
    const late = workout("midnight",new Date(2026,11,13,23,30).getTime(),new Date(2026,11,14,0,30).getTime());
    const rows = loadRows([late], []);
    expect(rows[0]).toMatchObject({minutes:60,date:mon});
    expect(loadWeek(rows,day(-1),sun).count).toBe(0);
    expect(loadWeek(rows,mon,sun).count).toBe(1);
  });
});

describe("the combined week", () => {
  it("keeps the four sports in one unit, sums same-day activities, excludes active, future and other weeks", () => {
    const active = workout("b",gym.startedAt,null,"active");
    const all = loadRows([gym,active],[rated,sport(-1),sport(1,7,60),sport(1,2,30,"flexibility"),
      sport(4,4,45,"step"),sport(6),sport(7)]);
    const week = loadWeek(all,day(2),day(5));
    expect(week).toMatchObject({count:4,rated:4,minutes:190,points:990});
    expect(week.days.map(d => d.points)).toEqual([330,480,null,null,180,null,null]);
    expect(week.kinds.map(g => [g.kind,g.points])).toEqual([
      ["squash",420],["gym",330],["step",180],["flexibility",60],
    ]);
    expect(week.days[1].rows).toHaveLength(2);
    expect(loadWeek(all,sun,sun).count).toBe(5);
    expect(loadWeek(all,mon,sun).rows.some(r => r.id === "b")).toBe(false);
  });

  it("reports incomplete ratings without fabricating scores or losing known durations", () => {
    const rows = loadRows([gym], []);
    expect(units(rows[0])).toBeNull();
    expect(totals(rows)).toEqual({count:1,rated:0,minutes:60,points:null,missingMinutes:0,matches:0,estimatedMatches:0});
    const week = loadWeek([...rows,sport(1,2,30,"flexibility")],mon,sun);
    expect(week).toMatchObject({count:2,rated:1,minutes:90,points:60});
    expect(loadTip(week).code).toBe("partial");
  });

  it("asks for corrections for missing, negative or implausible lengths, never estimates RPE from sets", () => {
    for (const end of [null,gym.startedAt,gym.startedAt - 1,gym.startedAt + 86400001]) {
      const s = {...gym,finishedAt:end};
      const rows = loadRows([s],[]);
      expect(rows[0].minutes).toBeNull();
      expect(totals(rows)).toMatchObject({points:null,missingMinutes:1});
      expect(units(loadRows([s],[rated])[0])).toBe(330);
    }
    expect(loadRows([gym],[])[0].rpe).toBeNull();
  });

  it("recalculates weeks after a date and kind edit; deleting a gym rating leaves the visit", () => {
    const first = sport(1);
    const data = [first,rated];
    const edited = saveLoadEntry(data,{...first,kind:"step",date:day(-2)},[gym]);
    expect(loadWeek(loadRows([gym], edited),mon,sun).count).toBe(1);
    expect(loadWeek(loadRows([gym], edited),day(-2),sun).kinds[0].kind).toBe("step");
    const after = removeLoadEntry(edited,"gym",gym.id);
    expect(loadWeek(loadRows([gym],after),mon,sun)).toMatchObject({count:1,rated:0,points:null});
  });

  it("leaves prescriptions, deload, history and the result of finishSessionWithHistory unchanged", () => {
    const plan = createSeedProgram(gym.startedAt);
    const id = plan.workouts[0].id;
    const prev = { ...createSession(plan,id,"a",gym.startedAt), ...gym, status:"done" as const };
    const current = createSession(plan,id,"b",gym.finishedAt! + 10);
    const history = [prev];
    const now = gym.finishedAt! + 70000;
    const before = JSON.stringify({ plan, current, history });
    const result = finishSessionWithHistory(current,plan,history,[],now);
    const data = saveLoadEntry([sport(0,9,90)],rated,history);
    const week = loadWeek(loadRows([...history,current],data),mon,sun);
    expect(week.count).toBe(2);
    expect(loadTip(week).code).toBe("hard");
    expect(JSON.stringify({ plan, current, history })).toBe(before);
    expect(finishSessionWithHistory(current,plan,history,[],now)).toEqual(result);
  });
});

describe("match-aware totals", () => {
  const tournament: SportActivity = {
    ...sport(5,8,65), event:{ format:"tournament", durations:[15,null,30] },
  };
  const club: SportActivity = {
    ...sport(6,7,50), event:{ format:"club", durations:[10,15,25] },
  };

  it("counts one event per session, adds playing minutes once and tracks estimates at each level", () => {
    const timed = sport(1,5,60);
    const step = sport(5,4,50,"step");
    const week = loadWeek(loadRows([], [tournament,club,timed,step]),mon,sun);
    expect(week).toMatchObject({count:4,matches:6,estimatedMatches:1,minutes:225,rated:4,points:1370});
    expect(week.days[5]).toMatchObject({count:2,matches:3,estimatedMatches:1,minutes:115,points:720});
    expect(week.days[6]).toMatchObject({count:1,matches:3,estimatedMatches:0,minutes:50,points:350});
    expect(week.kinds[0]).toMatchObject({kind:"squash",count:3,matches:6,estimatedMatches:1,points:1170});
    expect(week.kinds[1]).toMatchObject({kind:"step",matches:0,estimatedMatches:0,points:200});
    expect(loadTip(week).code).toBe("adjacent");
    expect(loadTip(week).text).toContain("турнир по сквошу");
    expect(loadTip(week).text).toContain("клубный день");
  });

  it("updates estimates and points when a missing length is completed; ignores future matches", () => {
    const original = [tournament,club];
    const changed: SportActivity = {
      ...tournament, minutes:70, event:{ format:"tournament", durations:[15,25,30] },
    };
    const updated = saveLoadEntry(original, changed, []);
    expect(loadWeek(loadRows([],original),mon,day(5))).toMatchObject({count:1,matches:3,estimatedMatches:1,points:520});
    expect(loadWeek(loadRows([],updated),mon,day(5))).toMatchObject({count:1,matches:3,estimatedMatches:0,points:560});
    const after = removeLoadEntry(updated,"squash",changed.id);
    expect(loadWeek(loadRows([],after),mon,sun)).toMatchObject({count:1,matches:3,estimatedMatches:0,points:350});
  });

  it("does not treat one tournament as multiple workouts and qualifies estimated shares", () => {
    expect(loadTip(loadWeek([tournament],mon,sun)).code).toBe("hard");
    const week = loadWeek([tournament,sport(0,2,30),sport(2,3,30)],mon,sun);
    expect(loadTip(week).code).toBe("peak");
    expect(loadTip(week).text).toContain("около 78%");
  });
});

describe("schedule prompts", () => {
  const advice = (...rows: SportActivity[]) => loadTip(loadWeek(rows,mon,sun));
  it("explains stacked hard efforts without using the number of workouts alone", () => {
    expect(advice(sport(0,7),sport(0,9,60,"step")).code).toBe("double");
    expect(advice(sport(0,7),sport(0,2,30,"flexibility")).code).toBe("hard");
    expect(advice(sport(0,6),sport(1,6)).code).toBe("even");
  });
  it("carries Sunday context across weeks without adding Sunday points twice", () => {
    const week = loadWeek([sport(-1,8),sport(0,7,30,"step")],mon,mon);
    expect(week.points).toBe(210);
    expect(loadTip(week)).toMatchObject({code:"adjacent"});
    expect(loadTip(week).text).toContain("сквош");
    expect(loadTip(week).text).toContain("степ");
    expect(advice(sport(-2,10),sport(0,8)).code).toBe("hard");
    expect(advice(sport(0,7),sport(1,7)).code).toBe("adjacent");
  });
  it("uses concentration only when at least three entries are rated", () => {
    expect(advice(sport(0,4,60),sport(1,4,20),sport(2,4,20)).code).toBe("peak");
    expect(advice(sport(0,4,59),sport(1,4,20),sport(2,4,21)).code).toBe("even");
    expect(advice(sport(0,4,90),sport(1,4,10)).code).toBe("even");
    expect(advice().code).toBe("empty");
  });
});
