import { createContext, useContext, type ReactNode } from "react";
import { useRobotStateMachine } from "../components/robot/useRobotStateMachine";

type RobotContextValue = ReturnType<typeof useRobotStateMachine>;

const RobotContext = createContext<RobotContextValue | null>(null);

export function RobotProvider({ children }: { children: ReactNode }) {
  const machine = useRobotStateMachine();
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
