import { useEffect, useRef } from "react";
import { beep, vibrate } from "./feedback";
import type { Program } from "./types";

type Signals = Pick<Program,"sound"|"vibrate">;

// The deadline belongs to the active workout, even when the technique page is open.
export function scheduleRestAlert(deadline: number, onExpire: () => void) {
  const remaining = deadline - Date.now();
  if (remaining < -2200) return () => {};
  const timer = setTimeout(() => {
    if (Date.now()-deadline < 2200) onExpire();
  }, Math.max(0,remaining));
  return () => clearTimeout(timer);
}

export function useRestAlert(deadline:number|null|undefined, signals: Signals|null) {
  const sounded = useRef<number|null>(null);
  const sound = signals?.sound;
  const vibration = signals?.vibrate;
  useEffect(() => {
    if (deadline == null || sounded.current === deadline) return;
    return scheduleRestAlert(deadline, () => {
      if (sounded.current === deadline) return;
      sounded.current = deadline;
      if (sound) beep();
      if (vibration) vibrate();
    });
  }, [deadline,sound,vibration]);
}
