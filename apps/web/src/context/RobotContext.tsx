import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useRobotStateMachine } from "../components/robot/useRobotStateMachine";

type RobotContextValue = ReturnType<typeof useRobotStateMachine>;

const RobotContext = createContext<RobotContextValue | null>(null);

export function RobotProvider({ children }: { children: ReactNode }) {
  const machine = useRobotStateMachine();
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);

  // Context-aware route reactions when Mode B (Active 3D Robot) is open
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    if (!machine.isModeB) return;

    if (pathname === "/risk") {
      machine.triggerGesture("POINTING", 2400);
    } else if (pathname === "/portfolio") {
      machine.triggerGesture("EXPLAINING", 2200);
    } else if (pathname === "/goals") {
      machine.triggerGesture("THUMBS_UP", 2000);
    }
  }, [pathname, machine]);

  return (
    <RobotContext.Provider value={machine}>{children}</RobotContext.Provider>
  );
}

export function useRobotCompanion(): RobotContextValue {
  const ctx = useContext(RobotContext);
  if (!ctx) {
    throw new Error("useRobotCompanion must be used within a RobotProvider");
  }
  return ctx;
}
