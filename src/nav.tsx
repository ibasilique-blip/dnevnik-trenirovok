import { createContext, useContext, type ReactNode } from "react";

export type Route =
  | { name: "home"; toast?: boolean; workoutId?: string }
  | { name: "workout"; workoutId: string }
  | { name: "detail"; workoutId: string; slotId: string }
  | { name: "libraryDetail"; libraryId: string; workoutId?: string }
  | { name: "edit"; workoutId: string }
  | { name: "slot"; workoutId: string; slotId: string }
  | { name: "session" }
  | { name: "history" }
  | { name: "sessionDetail"; sessionId: string }
  | { name: "progress"; date?: string }
  | { name: "exercises" }
  | { name: "load"; date?: string }
  | { name: "chart"; slotId: string }
  | { name: "library"; workoutId?: string }
  | { name: "settings" };

interface NavApi {
  route: Route;
  push: (route: Route) => void;
  pop: () => void;
  go: (route: Route) => void;
}

const Ctx = createContext<NavApi | null>(null);

export function NavProvider({ value, children }: { value: NavApi; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNav(): NavApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("Нет навигации");
  return ctx;
}
