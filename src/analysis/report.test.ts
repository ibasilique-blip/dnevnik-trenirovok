import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createSession, parseBackup, toBackup } from "../logic";
import { matchStats, removeLoadEntry, restoredLoad, saveLoadEntry } from "../load-data";
import { noon, shiftDay, type LoadRow } from "../load-week";
import { createSeedProgram } from "../seed";
import { buildReport, rowId, type Dataset } from "./report";
import { buckets } from "../screens/InsightCharts";
import Insights from "../screens/Insights";
import type { SportActivity } from "../types";

const today="2026-12-19";
const program=createSeedProgram(noon("2026-05-01").getTime());
function sample(date:string,id:string,reps:number) {
  const s=createSession(program,program.workouts[0].id,id,noon(date).getTime());
  s.status="done";
  s.finishedAt=s.startedAt+3600000;
  s.queue=s.queue.filter(s=>s.slotId==="t1-2a");
  s.exercises=s.exercises.filter(l=>l.slotId==="t1-2a");
  const log=s.exercises[0];
  log.plannedWeight=25;
  log.techniqueStable=true;
  log.sets.forEach(s=>{s.weight=25;s.reps=reps;s.rir=2});
  return s;
}
const empty=():Dataset=>({sessions:[],entries:[],program,today});
function activity(date=today,id="a"):SportActivity {
  const event={format:"tournament" as const,durations:[13,null,24]};
  return {id,kind:"squash",date,event,minutes:matchStats(event).minutes,rpe:8,note:"DO NOT EXPORT"};
}
const week=(d:Dataset)=>buildReport(d,"week",today);
const render=(data:Dataset)=>renderToStaticMarkup(createElement(Insights,{data}));
describe("report integration",()=>{
  it("recalculates with changes in duration, date, sport or removal",()=>{
    const d=empty(), event=activity();
    d.entries=[event];
    expect(week(d).periods.current).toMatchObject({points:456,estimatedMatches:1,matches:3});
    d.entries=saveLoadEntry(d.entries,{...event,event:{...event.event!,durations:[13,10,24]},minutes:47},[]);
    expect(week(d).periods.current).toMatchObject({points:376,estimatedMatches:0});
    d.entries=saveLoadEntry(d.entries,{id:"a",kind:"step",date:"2026-12-09",rpe:6,minutes:50},[]);
    expect(week(d).periods.current.points).toBeNull();
    expect(week(d).periods.previous.points).toBe(300);
    d.entries=removeLoadEntry(d.entries,"step","a");
    expect(week(d).rows).toEqual([]);
  });
  it("keeps v1 import semantics without a ratings array, even for equal IDs across sources",()=>{
    const d=empty();
    const backup=parseBackup(JSON.parse(JSON.stringify(toBackup(program,[sample(today,"a",12)]))));
    expect(backup.ok).toBe(true);
    if (!backup.ok) throw Error("v1");
    d.sessions=backup.data.sessions;
    d.entries=restoredLoad(backup.data,[activity(),{kind:"gym",id:"deleted",rpe:9,minutes:60}]);
    const r=week(d);
    expect(r.periods.current).toMatchObject({count:2,points:456,rated:1,minutes:117});
    expect(r.rows.map(rowId).sort()).toEqual(["gym:a","squash:a"]);
    expect(r.findings.find(x=>x.topic==="Внимание")!.ids).toEqual(["gym:a"]);
    expect(r.periods.delta).toBeNull();
    expect(JSON.stringify(r.facts)).not.toContain("DO NOT EXPORT");
    expect(JSON.parse(JSON.stringify(r.facts))).toEqual(r.facts);
  });
  it("keeps a manual gym rating separate from elapsed time and removes stale references",()=>{
    const d=empty();
    d.sessions=[sample(today,"a",12)];
    d.entries=[{kind:"gym",id:"a",rpe:7,minutes:43}];
    expect(week(d).periods.current).toMatchObject({points:301,minutes:43});
    d.entries=removeLoadEntry(d.entries,"gym","a");
    expect(week(d).periods.current).toMatchObject({points:null,minutes:60,rated:0});
    d.entries=[{kind:"gym",id:"a",rpe:7,minutes:43}]; d.sessions=[];
    expect(week(d).periods.current.count).toBe(0);
  });
  it("invalidates findings and the basis for records after an edit and a deletion",()=>{
    const d=empty();
    d.sessions=[sample("2026-12-12","a",12),sample(today,"b",13)];
    expect(week(d).body.exercises[0].record).toBe(true);
    const up=week(d).findings.find(x=>x.topic==="Прогресс")!;
    expect(up.text).toContain("36 → 39");
    expect(up.ids).toEqual(["gym:a","gym:b"]);
    d.sessions[1].exercises[0].sets.forEach(s=>s.reps=11);
    expect(week(d).body.exercises[0].status).toBe("down");
    d.sessions.shift();
    expect(week(d).body.exercises[0].status).toBe("insufficient");
    expect(week(d).findings.every(x=>!x.ids.includes("gym:a"))).toBe(true);
  });
  it("does not infer a gym return from an earlier sport alone",()=>{
    const d=empty();
    d.entries=[activity("2026-10-01")];d.sessions=[sample(today,"b",12)];
    expect(week(d).findings[1].text).toContain("мало сопоставимых");
    d.sessions.unshift(sample("2026-10-01","a",12));
    expect(week(d).findings[0].text).toContain("после паузы");
  });
  it("has no effect on the session, program or backup and excludes future and active data",()=>{
    const d=empty();
    const s=sample(today,"a",12);
    d.sessions=[s,createSession(program,program.workouts[0].id,"b")];
    d.entries=[activity(shiftDay(today,1)),{id:"a",kind:"gym",minutes:45,rpe:7}];
    const before=JSON.stringify(d);
    const r=week(d);
    expect(r.periods.current.count).toBe(1);
    for(const f of r.findings) expect(f.ids).toEqual(["gym:a"]);
    expect(JSON.stringify(d)).toBe(before);
  });
  it("makes missing data distinct from zero and gives no invented records for an empty week",()=>{
    const d=empty();const r=week(d);
    expect(r.findings).toHaveLength(2);
    expect(r.findings.flatMap(x=>x.ids)).toEqual([]);
    expect(render(d)).toContain("Нет записанных занятий");
    expect(render(d)).not.toContain("NaN");
  });
  it("supports older sessions without a queue, technique or ratings",()=>{
    const d=empty(); const s=sample(today,"old",12);
    Reflect.deleteProperty(s,"queue");
    delete s.exercises[0].techniqueStable;
    d.sessions=[s];
    expect(week(d).body.plan.unknown).toBe(1);
    expect(week(d).body.exercises[0].status).toBe("insufficient");
    expect(render(d)).toContain("Учтено 0 из 1");
  });
  it("shows identical totals in grouped and daily views across twelve months",()=>{
    const d=empty();
    for(let i=0;i<365;i+=3) d.entries.push(activity(shiftDay(today,-i),"s"+i));
    for(let month=1;month<=12;month++) {
      const r=buildReport(d,"month","2026-"+String(month).padStart(2,"0")+"-01");
      for(const monthly of [true,false]){
        const b=buckets(r.periods.current,monthly);
        expect(b.reduce((sum,x)=>sum+(x.points??0),0)).toEqual(r.periods.current.points);
        expect(new Set(b.flatMap(x=>x.rows).map((r:LoadRow)=>rowId(r))).size).toEqual(r.periods.current.count);
      }
    }
  });
});
