import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scheduleRestAlert } from "./rest";
describe("rest alert outside the set screen", () => {
  beforeEach(()=>{vi.useFakeTimers()});
  afterEach(()=>{vi.useRealTimers()});
  it("keeps the original deadline across screen changes",()=>{
    const ring = vi.fn();
    const end = Date.now()+90000;
    const cancel = scheduleRestAlert(end,ring);
    vi.advanceTimersByTime(28000);
    cancel();
    scheduleRestAlert(end,ring);
    vi.advanceTimersByTime(61999);
    expect(ring).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30000);
    expect(ring).toHaveBeenCalledTimes(1);
  });
  it("cancels the old deadline after changing or skipping a rest",()=>{
    const ring=vi.fn();
    const end=Date.now()+90000;
    scheduleRestAlert(end,ring)();
    const skip = scheduleRestAlert(end+30000,ring);
    vi.advanceTimersByTime(91000);
    skip();
    vi.advanceTimersByTime(31000);
    expect(ring).not.toHaveBeenCalled();
  });
  it("does not replay an expired alarm on a later visit",()=>{
    const ring=vi.fn();
    scheduleRestAlert(Date.now()-60000,ring);
    vi.runAllTimers();
    expect(ring).not.toHaveBeenCalled();
  });
});
