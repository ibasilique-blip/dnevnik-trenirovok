let ctx: AudioContext | null = null;
let wake: WakeLockSentinel | null = null;

function audioCtor(): typeof AudioContext | undefined {
  const w = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function unlockAudio(): void {
  const Ctor = audioCtor();
  if (!Ctor) return;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
}

export function beep(): void {
  unlockAudio();
  if (!ctx) return;
  const start = ctx.currentTime;
  const tone = (freq: number, at: number) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    osc.connect(gain);
    gain.connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.26);
  };
  tone(880, start);
  tone(1175, start + 0.16);
}

export function vibrate(pattern: number | number[] = [180, 80, 180]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS has no vibration API */
  }
}

export async function holdScreen(): Promise<void> {
  try {
    wake = await navigator.wakeLock?.request("screen");
  } catch {
    wake = null;
  }
}

export function releaseScreen(): void {
  void wake?.release();
  wake = null;
}
