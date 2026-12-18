import { lazy, Suspense, useState } from "react";
import { useDiary } from "./store";
import { NavProvider, type Route } from "./nav";
import { IconChart, IconHome, IconMore, IconCatalog } from "./icons";
import { HomeScreen } from "./screens/Home";
import { WorkoutScreen } from "./screens/Workout";
import { DetailScreen } from "./screens/Detail";
import { SessionScreen } from "./screens/Session";
import { ChartScreen, ProgressScreen } from "./screens/Progress";
import { SettingsScreen } from "./screens/Settings";
import { HistoryScreen, SessionDetailScreen } from "./screens/History";
import { EditorScreen, SlotEditor } from "./screens/Editor";

const LibraryScreen = lazy(() => import("./screens/Library"));

const TABS: Route["name"][] = ["home", "progress", "library", "settings"];

export function App() {
  const diary = useDiary();
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);
  const route = stack[stack.length - 1] ?? { name: "home" as const };
  const nav = {
    route,
    push: (next: Route) => setStack((cur) => [...cur, next]),
    pop: () => setStack((cur) => (cur.length > 1 ? cur.slice(0, -1) : cur)),
    go: (next: Route) => setStack([next]),
  };
  if (!diary.ready || !diary.program) {
    return (
      <div className="splash">
        <span>Дневник</span>
      </div>
    );
  }
  const tabbed = TABS.includes(route.name);
  const docked = route.name === "workout" || route.name === "libraryDetail" || route.name === "session";
  const thumb = route.name === "home" || route.name === "settings";
  const mainClass = tabbed ? (thumb ? "main tabbed has-dock" : "main tabbed") : docked ? "main docked" : "main plain";
  return (
    <NavProvider value={nav}>
      <div className="shell">
        <main className={mainClass}>
          {route.name === "home" && <HomeScreen />}
          {route.name === "workout" && <WorkoutScreen workoutId={route.workoutId} />}
          {route.name === "detail" && <DetailScreen workoutId={route.workoutId} slotId={route.slotId} />}
          {route.name === "edit" && <EditorScreen workoutId={route.workoutId} />}
          {route.name === "slot" && <SlotEditor workoutId={route.workoutId} slotId={route.slotId} />}
          {route.name === "session" && <SessionScreen />}
          {route.name === "history" && <HistoryScreen />}
          {route.name === "sessionDetail" && <SessionDetailScreen sessionId={route.sessionId} />}
          {route.name === "progress" && <ProgressScreen />}
          {route.name === "chart" && <ChartScreen slotId={route.slotId} />}
          {(route.name === "library" || route.name === "libraryDetail") && (
            <Suspense fallback={<p className="empty">Открываем каталог…</p>}>
              <LibraryScreen workoutId={route.workoutId} detail={route.name === "libraryDetail" ? route.libraryId : undefined} />
            </Suspense>
          )}
          {route.name === "settings" && <SettingsScreen />}
        </main>
        {tabbed && (
          <nav className="tabbar" aria-label="Разделы">
            <button type="button" className={route.name === "home" ? "on" : ""} onClick={() => nav.go({ name: "home" })}>
              <IconHome />
              Главная
            </button>
            <button type="button" className={route.name === "progress" ? "on" : ""} onClick={() => nav.go({ name: "progress" })}>
              <IconChart />
              Прогресс
            </button>
            <button type="button" className={route.name === "library" ? "on" : ""} onClick={() => nav.go({ name: "library" })}>
              <IconCatalog />
              Каталог
            </button>
            <button type="button" className={route.name === "settings" ? "on" : ""} onClick={() => nav.go({ name: "settings" })}>
              <IconMore />
              Ещё
            </button>
          </nav>
        )}
      </div>
    </NavProvider>
  );
}
