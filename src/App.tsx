import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { useRestAlert } from "./rest";
import { useDiary } from "./store";
import { NavProvider, type Route } from "./nav";
import { IconLift, IconPlot, IconTune, IconBook, Mark, IconHistory } from "./icons";
import { LoadScreen } from "./screens/Load";
import { HomeScreen } from "./screens/Home";
import { WorkoutScreen } from "./screens/Workout";
import { DetailScreen } from "./screens/Detail";
import { ChartScreen, ProgressScreen, ExerciseIndex } from "./screens/Progress";
import { SettingsScreen } from "./screens/Settings";
import { HistoryScreen, SessionDetailScreen } from "./screens/History";
import { EditorScreen, SlotEditor } from "./screens/Editor";

const SessionScreen = lazy(() => import("./screens/Session").then(m => ({ default: m.SessionScreen })));
const LibraryScreen = lazy(() => import("./screens/Library"));

const TABS: Route["name"][] = ["home", "progress", "library", "settings"];

export function App() {
  const diary = useDiary();
  useRestAlert(diary.active?.restUntil,diary.program);
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);
  const route = stack[stack.length - 1] ?? { name: "home" as const };
  const positions = useRef(new WeakMap<Route, number>());
  const remember = () => positions.current.set(route, window.scrollY);
  const nav = {
    route,
    push: (next: Route) => { remember(); setStack((cur) => [...cur, next]); },
    pop: () => setStack((cur) => cur.length > 1 ? cur.slice(0, -1) : [{name:"home"}]),
    go: (next: Route) => setStack([next]),
  };
  useLayoutEffect(() => {
    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;
    main.focus({ preventScroll: true });
    window.scrollTo(0, positions.current.get(route) ?? 0);
  }, [route, diary.ready]);
  if (!diary.ready || !diary.program) {
    return (
      <div className="splash">
        <span>Дневник</span>
      </div>
    );
  }
  const tabbed = TABS.includes(route.name) && !(route.name === "library" && route.workoutId);
  const sections = [
    ["home", "Тренировка", IconLift],
    ["progress", "Прогресс", IconPlot],
    ["library", "Каталог", IconBook],
    ["settings", "Настройки", IconTune],
  ] as const;
  const docked = route.name === "load" || route.name === "workout" || route.name === "libraryDetail" || route.name === "session";
  const thumb = route.name === "home" || route.name === "settings";
  const mainClass = tabbed ? (thumb ? "main tabbed has-dock" : "main tabbed") : docked ? "main docked" : "main plain";
  return (
    <NavProvider value={nav}>
      <div className={"shell route-" + route.name}>
        {tabbed && <header className="mast">
          <div className="brand"><Mark/>Дневник</div>
          <nav className="tabbar" aria-label="Разделы">
            {sections.map(([name, title, Graphic]) => <button key={name} type="button"
              aria-current={route.name === name ? "page" : undefined} className={route.name === name ? "on" : ""}
              onClick={() => nav.go({name})}><Graphic/>{title}</button>)}
          </nav>
          <button type="button" className="past" onClick={() => nav.push({name:"history"})}><IconHistory width={20} height={20}/>История</button>
        </header>}
        <main className={mainClass} tabIndex={-1}>
          {route.name === "home" && <HomeScreen />}
          {route.name === "load" && <LoadScreen />}
          {route.name === "workout" && <WorkoutScreen workoutId={route.workoutId} />}
          {route.name === "detail" && <DetailScreen workoutId={route.workoutId} slotId={route.slotId}/>}
          {route.name === "edit" && <EditorScreen workoutId={route.workoutId} />}
          {route.name === "slot" && <SlotEditor workoutId={route.workoutId} slotId={route.slotId} />}
          {route.name === "session" && <Suspense fallback={<p className="hint">Открываем тренировку…</p>}><SessionScreen /></Suspense>}
          {route.name === "history" && <HistoryScreen />}
          {route.name === "sessionDetail" && <SessionDetailScreen sessionId={route.sessionId} />}
          {route.name === "progress" && <ProgressScreen />}
          {route.name === "exercises" && <ExerciseIndex />}
          {route.name === "chart" && <ChartScreen slotId={route.slotId} />}
          {(route.name === "library" || route.name === "libraryDetail") && (
            <Suspense fallback={<p className="empty">Открываем каталог…</p>}>
              <LibraryScreen workoutId={route.workoutId} detail={route.name === "libraryDetail" ? route.libraryId : undefined} />
            </Suspense>
          )}
          {route.name === "settings" && <SettingsScreen />}
        </main>
      </div>
    </NavProvider>
  );
}
