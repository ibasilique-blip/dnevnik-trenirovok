import { describe, expect, it } from "vitest";
import { createSeedProgram } from "../seed";
import { createSession, parseBackup, recomputeEditedSession, toBackup } from "../logic";
import { localDay, noon, shiftDay } from "../load-week";
import type { ExerciseLog, Session } from "../types";
import { strength } from "./strength";

const day = "2026-06-01";
const end = "2026-12-31";
const program = createSeedProgram(noon("2026-01-01").getTime());
const slot = "t1-2a";

function lift(i: number, reps: number, weight = 25, rir = 2): Session {
  const start = noon(shiftDay(day, i)).getTime();
  const session = createSession(program, program.workouts[0].id, "g" + i, start);
  session.status = "done";
  session.finishedAt = start + 3600000;
  session.queue = session.queue.filter(s => s.slotId === slot);
  session.exercises = session.exercises.filter(x => x.slotId === slot);
  const log = session.exercises[0];
  log.techniqueStable = true;
  log.plannedWeight = weight;
  log.sets.forEach(s => { s.weight = weight; s.reps = reps; s.rir = rir; });
  return session;
}
const run = (sessions: Session[]) => strength(sessions, day, end, program);
const result = (sessions: Session[]) => run(sessions).exercises[0];
const series = (...values: number[]) => values.map((n,i) => lift(i * 4, n));
const log = (s: Session): ExerciseLog => s.exercises[0];

describe("strength analysis", () => {
  it("uses the earlier log only as evidence, without re-counting its sets or reading future results", () => {
    const [a, b, c] = series(12, 13, 14);
    const active = { ...lift(5, 9), status: "active" as const };
    const source = [c, active, b, a, a];
    const snapshot = JSON.stringify(source);
    const now = localDay(b.finishedAt!);
    const r = strength(source, now, now, program);
    expect(r.plan).toMatchObject({ planned:3, completed:3, matched:3, sessionIds:["g4"] });
    expect(r.exercises[0]).toMatchObject({ status:"up", record:true, evidence:["g0","g4"] });
    expect(r.exercises[0].points[1]).toMatchObject({ reps:39, volume:975, weight:25, rir:2 });
    expect(r.muscles.find(m => m.id === "chest")).toMatchObject({ sets:3, improved:1, slotIds:[slot] });
    expect(r.transitions).toHaveLength(1);
    expect(JSON.stringify(source)).toBe(snapshot);
    expect(strength(source, "2026-08-01", end).exercises).toHaveLength(0);
    expect(run([]).plan.planned).toBe(0);
  });
  it("requires complete matching sides for plan adherence, reports both totals and uses per-set minima", () => {
    const x = lift(0, 13);
    log(x).unilateral = true;
    log(x).sets.forEach((s,i) => {
      s.reps = s.rir = null;
      s.left = { reps:i ? 14 : 11, rir:i ? 2 : 1 };
      s.right = { reps:i ? 12 : 15, rir:3 };
    });
    const r = run([x]);
    expect(r.exercises[0].points[0]).toMatchObject({ reps:35, volume:1950, left:39, right:39, rir:1 });
    expect(r.plan).toMatchObject({ planned:3, completed:3, matched:2 });
    log(x).sets[0].left.reps = null;
    expect(run([x]).plan.completed).toEqual(2);
    expect(result([x]).points).toHaveLength(0);
  });
  it("does not reward a trade between effort, reps, sides or external weight", () => {
    const a = lift(0, 13), b = lift(1, 14, 25, 1), c = lift(2, 12, 30, 2);
    for (const v of [b,c]) expect(result([a,v])).toMatchObject({ status:"insufficient", record:false });
    expect(run([a,b,c]).transitions).toHaveLength(0);
    for (const s of [a,b]) {
      log(s).unilateral = true;
      log(s).sets.forEach(set => {
        set.left = { reps:s === a ? 10 : 12, rir:2 };
        set.right = { reps:s === a ? 14 : 13, rir:2 };
      });
    }
    expect(result([a,b]).status).toBe("insufficient");
  });
  it("separates comparable changes of weight from fixed-weight sport observations", () => {
    const xs = [lift(0, 12), lift(1, 13), lift(2, 13, 27.5), lift(3, 14, 27.5)];
    const r = run(xs);
    expect(r.exercises[0]).toMatchObject({ status:"up", recordIds:["g1","g2","g3"] });
    expect(r.exercises[0].points).toHaveLength(4);
    expect(r.transitions).toHaveLength(2);
    expect(r.transitions[0].segment).not.toEqual(r.transitions[1].segment);
    expect(r.transitions[1].segment).toEqual(r.exercises[0].segment);
  });
  it("handles decreasing assistance, time and external load on bodyweight as different modes", () => {
    const xs = [lift(0,12,25), lift(4,12,20)];
    xs.forEach(s => { log(s).loadMode = "assisted"; });
    expect(result(xs)).toMatchObject({ status:"up", record:true });
    expect(result(xs).points[1].volume).toBe(36);
    xs.forEach(s => {
      const e = log(s);
      e.loadMode = "time"; e.plannedWeight = null;
      e.sets.forEach(t => { t.weight = null; t.reps = s === xs[0] ? 30 : 35; });
    });
    expect(result(xs)).toMatchObject({ status:"up", mode:"time" });
    expect(result(xs).points[1]).toMatchObject({ reps:105, volume:105, weight:null });
    xs.forEach(s => {
      const e = log(s);
      e.loadMode = "bodyweight"; e.plannedWeight = s === xs[0] ? null : 5;
      e.repsAreMax = true; e.repMin = e.repMax = 0;
      e.sets.forEach(t => { t.weight = e.plannedWeight; t.reps = 16; });
    });
    expect(result(xs).points.map(p => p.weight)).toEqual([0,5]);
    expect(result(xs).points[1].volume).toEqual(48);
    expect(result(xs).status).toBe("up");
  });
  it("separates a single lower result, a series of declines and a possible plateau below the ceiling", () => {
    expect(result(series(14,13)).status).toBe("down");
    expect(result(series(15,14,13))).toMatchObject({status:"decline", evidence:["g0","g4","g8"]});
    expect(result(series(14,14,14)).status).toBe("same");
    expect(result(series(15,15,15,15)).status).toBe("same");
    expect(result(series(14,14,14,14)).status).toBe("plateau");
    expect(run(series(15,14,13)).muscles[0].declining).toBe(1);
    expect(result(series(15,12,14)).record).toBe(false);
  });
  it("never treats deload as a drop and never forgets a prior record after it", () => {
    const xs = series(15,8,12,13);
    xs[1].deloadApplied = true;
    log(xs[1]).deloadSkipped = true;
    expect(result(xs.slice(0,2))).toMatchObject({status:"deload", points:[]});
    expect(result(xs.slice(0,3)).status).toBe("insufficient");
    expect(run(xs).plan).toMatchObject({deloads:1, planned:12, completed:12, matched:9, excluded:1});
    expect(result(xs)).toMatchObject({ status:"up", record:false });
    expect(run(xs).transitions).toHaveLength(1);
  });
  it("breaks a sequence after a changed plan, edit timestamp, exercise variant, manual drill, overlap or long gap", () => {
    const a = lift(0,12);
    const b = lift(4,13);
    const changed = structuredClone(program);
    changed.workouts[0].slots.find(p => p.id === slot)!.planEditedAt = a.finishedAt;
    expect(strength([a,b], day, end, changed).exercises[0].status).toBe("insufficient");
    for (const patch of [{repMin:11}, {contentKey:"other"}, {name:"Новый вариант"}, {contentKey:"db:manual:drill"}]) {
      const next = structuredClone(b);
      Object.assign(log(next), patch);
      expect(run([a,next]).transitions).toHaveLength(0);
      expect(result([a,next]).status).toBe("insufficient");
    }
    expect(result([a, { ...b, startedAt:a.startedAt }]).status).toBe("insufficient");
    expect(result([a, lift(36,13)]).status).toBe("insufficient");
  });
  it("accepts legacy backups without inventing historical RIR, queues, or technique confirmations", () => {
    const xs = series(13,14,15);
    delete log(xs[0]).techniqueStable;
    xs[1].queue = [];
    log(xs[2]).sets[1].rir = null;
    const old = parseBackup(JSON.parse(JSON.stringify(toBackup(program, xs))));
    if (!old.ok) throw new Error("Legacy backup rejected");
    const r = run(old.data.sessions);
    expect(r.plan).toMatchObject({unknown:1, unconfirmed:1, excluded:3, planned:6, completed:6});
    expect(r.exercises[0].excluded).toHaveLength(3);
    expect(r.transitions).toEqual([]);
  });
  it("observes corrected and deleted records without cache or accidental changes to prescriptions", () => {
    const xs = series(12,13,14);
    const saved = JSON.stringify(program);
    expect(result(xs).record).toBe(true);
    const draft = structuredClone(xs[2]);
    log(draft).sets[0].reps = 8;
    const edit = recomputeEditedSession(draft, xs, program);
    expect(result([xs[0],xs[1],edit.session])).toMatchObject({status:"insufficient",record:false});
    expect(run([xs[0],xs[1],edit.session]).plan.matched).toBe(8);
    expect(result(xs.slice(0,2)).evidence).toEqual(["g0","g4"]);
    expect(JSON.stringify(program)).toBe(saved);
  });
  it("rejects mixed loads and incomplete plans while retaining actual attendance", () => {
    const xs = series(12,13,14);
    log(xs[1]).sets[1].weight = 24;
    expect(run(xs).plan).toMatchObject({matched:8,completed:9});
    expect(result(xs).points).toHaveLength(1);
    log(xs[1]).sets.pop();
    expect(run(xs).plan).toMatchObject({planned:9,matched:7,completed:8});
    expect(run(xs).transitions).toHaveLength(0);
  });
});

describe("recording boundaries", () => {
  it("ignores the first pair after 14 blank gym days or a slot lull, allowing normal rotation", () => {
    const a = lift(0,12);
    expect(result([a, lift(14,13)]).status).toBe("up");
    expect(result([a, lift(15,13)]).status).toBe("insufficient");
    const others = [lift(10,12), lift(20,13)];
    others.forEach(s => { log(s).slotId = "other"; s.queue.forEach(q => { q.slotId = "other"; }); });
    expect(result([a, ...others, lift(28,13)]).status).toBe("up");
    expect(result([a, ...others, lift(29,13)]).status).toBe("insufficient");
  });
  it("keeps a trial with no prescribed weight outside the plan-matching denominator", () => {
    const s = lift(0,14);
    log(s).plannedWeight = null;
    expect(run([s]).plan).toMatchObject({planned:3, completed:3, verifiable:0, matched:0});
    expect(result([s]).points).toHaveLength(0);
  });
  it("distinguishes a locked log from an actual deload and a manual override for the future", () => {
    const xs = series(12,13);
    log(xs[1]).manualWeightOverride = true;
    expect(result(xs).status).toBe("up");
    log(xs[1]).deloadSkipped = true;
    expect(result(xs).status).toBe("insufficient");
    expect(run(xs).plan.deloads).toBe(0);
  });
});

it("respects the max-reps ceiling and labels 4+ as a reserve category", () => {
  const xs = series(16,16,16,16);
  xs.forEach(s => {
    const e = log(s);
    e.repsAreMax = true;
    e.repMin = e.repMax = 0;
    e.loadMode = "bodyweight";
    e.plannedWeight = null;
    e.sets.forEach(t => { t.weight = null; t.rir = 4; });
  });
  expect(result(xs).status).toBe("same");
  expect(result(xs).reason).toContain("4+");
  xs.forEach(s => log(s).sets.forEach(t => { t.reps = 12; }));
  expect(result(xs).status).toBe("plateau");
});

it("uses primary muscles once per set and never retrofits a new override on an older plan", () => {
  const custom = structuredClone(program);
  const s = custom.workouts[0].slots.find(p => p.id === slot)!;
  s.muscleOverride = {primary:["biceps","biceps","triceps"],secondary:["abs"]};
  const xs = series(13,14);
  const report = strength(xs, day, end, custom);
  expect(report.muscles.map(m => m.id)).toEqual(["biceps","triceps"]);
  expect(report.muscles[0].sets).toBe(6);
  expect(report.plan.completed).toBe(6);
  s.planEditedAt = xs[1].finishedAt! + 1000;
  expect(strength(xs, day, end, custom).muscles.some(m => m.id === "chest")).toBe(true);
});

it("does not attribute records to a different exercise placed in the same slot", () => {
  const rows=series(12,13,10);
  log(rows[2]).name="Новое упражнение";
  expect(result(rows.slice(0,2)).record).toBe(true);
  expect(result(rows)).toMatchObject({name:"Новое упражнение",record:false,recordIds:[]});
});
