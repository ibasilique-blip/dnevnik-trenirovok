import { type CSSProperties, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { ExerciseMedia } from "../catalog";
import { IconPlay } from "../icons";
import "./card-player.css";

export type CardPlayerHandle = { seek: (i: number) => void; pause: () => void };
interface Props {
  media: ExerciseMedia;
  name: string;
  labels: readonly string[];
  phase: number;
  onPhase: (i: number) => void;
  /** Boundaries across the entire clip, then the representative frame for each step. */
  timing?: readonly [readonly number[], readonly number[]];
  onInfo: () => void;
  onFailure: () => void;
}

export const CardPlayer = forwardRef<CardPlayerHandle, Props>(function CardPlayer(
  { media, name, labels, phase, onPhase, timing, onInfo, onFailure }, ref,
) {
  const shell = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const pendingPlay = useRef(false);
  const [height, setHeight] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const expanded = height !== undefined;
  const still = phase === 1 ? 1 : 0;

  function pause() {
    pendingPlay.current = false;
    video.current?.pause();
    setPlaying(false);
  }

  function seekTo(t: number) {
    const clip = video.current;
    if (!clip) return;
    pause();
    if (clip.readyState < 1) pendingSeek.current = t;
    else clip.currentTime = t;
    setTime(t);
  }

  useImperativeHandle(ref, () => ({
    pause,
    seek: i => seekTo(timing?.[1][i] ?? 0),
  }));

  function play(clip: HTMLVideoElement) {
    if (!clip.hasAttribute("src")) {
      pendingPlay.current = true;
      setPlaying(true);
      return;
    }
    pendingPlay.current = false;
    void clip.play().catch(error => {
      if (!clip.isConnected || error.name === "AbortError") return;
      setPlaying(false);
      // A user gesture may be required again after an asynchronous load on iOS.
      if (error.name !== "NotAllowedError") onFailure();
    });
  }

  function toggle() {
    const clip = video.current;
    if (!clip) return;
    if (pendingPlay.current || !clip.paused) pause();
    else play(clip);
  }

  useEffect(() => {
    const clip = video.current;
    const source = media.video;
    if (!clip || !source) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    // Request only the open card's short loop. A full response (not a 206
    // byte range) can be reused by the existing technique-media service worker.
    async function load(target: HTMLVideoElement, url: string) {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (response.status !== 200) throw new Error("Incomplete clip");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        target.src = objectUrl;
      } catch {
        if (controller.signal.aborted) return;
        target.src = url;
      }
      if (pendingPlay.current) play(target);
    }
    void load(clip, source);
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      clip.pause();
      clip.removeAttribute("src");
      clip.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      pendingPlay.current = false;
      pendingSeek.current = null;
    };
  }, [media.video]);

  // Keep the same video node and playback time when expanding, even on iPhone.
  useLayoutEffect(() => {
    if (!expanded || !shell.current) return;
    const outside: HTMLElement[] = [];
    let node: HTMLElement = shell.current;
    while (node.parentElement && node.id !== "root" && node !== document.body) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          outside.push(sibling);
        }
      }
      node = node.parentElement;
    }
    zoom.current?.focus({ preventScroll: true });
    return () => { for (const sibling of outside) sibling.inert = false; };
  }, [expanded]);

  function sync(t: number) {
    setTime(t);
    if (!timing || !labels.length) return;
    const index = Math.max(0, timing[0].filter(start => start <= t).length - 1) % labels.length;
    if (index !== phase) onPhase(index);
  }

  function changeRate() {
    const next = rate === 1 ? 0.5 : rate === 0.5 ? 0.75 : 1;
    if (video.current) video.current.playbackRate = next;
    setRate(next);
  }

  const zoomLabel = expanded ? "Свернуть показ" : "Развернуть показ";
  const zoomButton = <button type="button" ref={zoom} className="ec-player-zoom" title={zoomLabel}
    aria-label={zoomLabel} onClick={() => setHeight(expanded ? undefined : shell.current?.offsetHeight)}>
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={expanded ? "M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5" : "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"}/>
    </svg>
  </button>;

  const playLabel = playing ? "Пауза" : "Смотреть";
  const speed = String(rate).replace(".", ",") + "×";
  return <div ref={shell} style={{ height }} className={"ec-player-root" + (expanded ? " ec-player-open" : "")}
    role={expanded ? "dialog" : "group"} aria-modal={expanded || undefined} aria-label={name + ". Черновой показ"}
    onKeyDown={event => {
      if (expanded && event.key === "Escape") {
        event.stopPropagation();
        setHeight(undefined);
        zoom.current?.focus({ preventScroll: true });
      }
    }}>
    <div className="ec-player-screen">
      <div className="ec-player-stage">
        {media.video ? <video ref={video} poster={media.poster} muted loop playsInline preload="auto"
          aria-label={name} onClick={toggle}
          onError={e => {
            const clip = e.currentTarget;
            if (clip.src.startsWith("blob:") && media.video) clip.src = media.video;
            else if (clip.isConnected && clip.hasAttribute("src")) onFailure();
          }}
          onLoadedMetadata={e => {
            const clip = e.currentTarget;
            if (Number.isFinite(clip.duration)) setDuration(clip.duration);
            clip.playbackRate = rate;
            if (pendingSeek.current !== null) {
              clip.currentTime = pendingSeek.current;
              pendingSeek.current = null;
            }
          }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onTimeUpdate={e => { if (!e.currentTarget.paused) sync(e.currentTarget.currentTime); }}
        /> : media.stills?.map((src, i) =>
          <img key={src} hidden={i !== still} src={src} alt={name + " · " + labels[i]}
            onError={onFailure} onClick={() => onPhase(1 - still)}/>)}
        {!expanded && <button type="button" className="ec-player-draft" onClick={() => { pause(); onInfo(); }}>
          Черновик
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
            strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>
          </svg>
        </button>}
        {!media.video && zoomButton}
      </div>
      {media.video ? <div className="ec-player-controls">
        <button type="button" className="ec-player-play" aria-label={playLabel} title={playLabel} onClick={toggle}>
          {playing ? <svg viewBox="0 0 24 24" aria-hidden="true">
            <path stroke="currentColor" strokeWidth="4" strokeLinecap="round" d="M8 5v14m8-14v14"/>
          </svg> : <IconPlay/>}
        </button>
        <input type="range" aria-label="Позиция видео" min="0" max={duration || 1} step="0.01"
          aria-valuetext={duration ? Math.floor(time) + " из " + Math.floor(duration) + " секунд" : "Загрузка"}
          value={duration ? time : 0} disabled={!duration}
          style={{ "--ec-progress": (duration ? 100 * time / duration : 0) + "%" } as CSSProperties}
          onChange={e => { const t = e.currentTarget.valueAsNumber; seekTo(t); sync(t); }}/>
        <button type="button" aria-label="Изменить скорость" title="Изменить скорость"
          aria-description={"Скорость " + speed} onClick={changeRate}>{speed}</button>
        {zoomButton}
      </div> : expanded && <div className="ec-player-frames">
        {[0, 1].map(i => <button key={i} type="button" aria-pressed={still === i}
          onClick={() => onPhase(i)}>{labels[i]}</button>)}
      </div>}
    </div>
  </div>;
});
