import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSafeRobotAnchors,
  pickNextRobotAnchor,
  type RobotAnchor,
} from "./robotAnchors";

export type RobotState =
  | "IDLE"
  | "PEEKING"
  | "GREETING"
  | "THINKING"
  | "ANSWERING"
  | "PRESENTING"
  | "HIDING"
  | "RELOCATING"
  | "MINIMIZED"
  | "PANEL_OPEN"
  | "ERROR"
  | "OFFLINE";

const HIDDEN_STORAGE_KEY = "finora-robot-hidden";

export function useRobotStateMachine() {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440,
  );
  const [anchors, setAnchors] = useState<RobotAnchor[]>(() =>
    getSafeRobotAnchors(typeof window !== "undefined" ? window.innerWidth : 1440),
  );
  const [currentAnchor, setCurrentAnchor] = useState<RobotAnchor>(() =>
    pickNextRobotAnchor(
      getSafeRobotAnchors(typeof window !== "undefined" ? window.innerWidth : 1440),
      null,
    ),
  );
  const [state, setState] = useState<RobotState>(() => {
    try {
      return window.localStorage.getItem(HIDDEN_STORAGE_KEY) === "1"
        ? "MINIMIZED"
        : "PEEKING";
    } catch {
      return "PEEKING";
    }
  });
  const [isBlinking, setIsBlinking] = useState(false);
  const timerRef = useRef<number | null>(null);
  const blinkTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Track viewport resize cleanly
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      setViewportWidth(w);
      const nextAnchors = getSafeRobotAnchors(w);
      setAnchors(nextAnchors);
      setCurrentAnchor((prev) =>
        nextAnchors.some((a) => a.id === prev.id)
          ? prev
          : pickNextRobotAnchor(nextAnchors, prev.id),
      );
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Transition PEEKING -> IDLE after peek-in animation
  useEffect(() => {
    if (state !== "PEEKING") return;
    clearTimers();
    timerRef.current = window.setTimeout(() => {
      setState("IDLE");
    }, 520);
    return clearTimers;
  }, [state, clearTimers]);

  // Subtle periodic blink in IDLE without rapid flickering
  useEffect(() => {
    if (state !== "IDLE") {
      setIsBlinking(false);
      return;
    }
    const scheduleBlink = () => {
      blinkTimerRef.current = window.setTimeout(() => {
        setIsBlinking(true);
        blinkTimerRef.current = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 320);
      }, 6500);
    };
    scheduleBlink();
    return () => {
      if (blinkTimerRef.current !== null) {
        window.clearTimeout(blinkTimerRef.current);
        blinkTimerRef.current = null;
      }
    };
  }, [state]);

  useEffect(() => clearTimers, [clearTimers]);

  const openPanel = useCallback(() => {
    if (state === "HIDING" || state === "RELOCATING") return;
    clearTimers();
    setState("PANEL_OPEN");
  }, [state, clearTimers]);

  const hideAndRelocate = useCallback(
    (mode: "minimize" | "repeek") => {
      if (state === "HIDING" || state === "RELOCATING") return;
      clearTimers();
      setState("HIDING");
      timerRef.current = window.setTimeout(() => {
        setState("RELOCATING");
        const nextAnchor = pickNextRobotAnchor(anchors, currentAnchor.id);
        setCurrentAnchor(nextAnchor);
        if (mode === "minimize") {
          try {
            window.localStorage.setItem(HIDDEN_STORAGE_KEY, "1");
          } catch {
            // Ignore storage errors
          }
          setState("MINIMIZED");
        } else {
          timerRef.current = window.setTimeout(() => {
            setState("PEEKING");
          }, 120);
        }
      }, 420);
    },
    [state, anchors, currentAnchor.id, clearTimers],
  );

  const restoreFromMinimized = useCallback(() => {
    clearTimers();
    try {
      window.localStorage.setItem(HIDDEN_STORAGE_KEY, "0");
    } catch {
      // Ignore storage errors
    }
    setCurrentAnchor((prev) => pickNextRobotAnchor(anchors, prev.id));
    setState("PEEKING");
  }, [anchors, clearTimers]);

  const setAiActivityState = useCallback(
    (next: "THINKING" | "ANSWERING" | "PRESENTING" | "OFFLINE" | "ERROR") => {
      setState(next);
    },
    [],
  );

  return {
    state,
    currentAnchor,
    viewportWidth,
    isBlinking,
    openPanel,
    hideAndRelocate,
    restoreFromMinimized,
    setAiActivityState,
  };
}
