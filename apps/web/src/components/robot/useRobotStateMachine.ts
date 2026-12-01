import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSafeRobotAnchors,
  pickNextRobotAnchor,
  type RobotAnchor,
} from "./robotAnchors";
import type {
  RobotAnimationClip,
  TurntableMode,
} from "./three/ThreeRobotCanvas";
import type { RobotFaceMood } from "./three/robotFaceTexture";

export type RobotState =
  | "HIDDEN"
  | "PEEKING"
  | "CLICKED"
  | "APPEARING"
  | "GREETING"
  | "STANDING"
  | "IDLE"
  | "LISTENING"
  | "THINKING"
  | "SPEAKING"
  | "POINTING"
  | "EXPLAINING"
  | "PRESENTING"
  | "VICTORY"
  | "CELEBRATING"
  | "DANCING"
  | "HEART"
  | "WALKING"
  | "TURNING"
  | "THUMBS_UP"
  | "NODDING"
  | "CONFUSED"
  | "SAD"
  | "ANGRY"
  | "HIDING"
  | "MINIMIZED"
  | "OFFLINE"
  | "ERROR";

const HIDDEN_STORAGE_KEY = "finora-robot-hidden";

export function mapStateTo3DClip(state: RobotState): {
  clip: RobotAnimationClip;
  mood: RobotFaceMood;
} {
  switch (state) {
    case "APPEARING":
    case "STANDING":
      return { clip: "appear", mood: "happy" };
    case "GREETING":
      return { clip: "wave", mood: "happy" };
    case "LISTENING":
      return { clip: "nod", mood: "listening" };
    case "NODDING":
      return { clip: "nod", mood: "happy" };
    case "THUMBS_UP":
      return { clip: "thumbsUp", mood: "excited" };
    case "THINKING":
      return { clip: "thinking", mood: "thinking" };
    case "SPEAKING":
      return { clip: "explain", mood: "speaking" };
    case "EXPLAINING":
      return { clip: "explain", mood: "happy" };
    case "PRESENTING":
      return { clip: "presenting", mood: "happy" };
    case "VICTORY":
      return { clip: "victory", mood: "excited" };
    case "CONFUSED":
      return { clip: "idle", mood: "confused" };
    case "SAD":
      return { clip: "idle", mood: "sad" };
    case "ANGRY":
      return { clip: "idle", mood: "angry" };
    case "POINTING":
      return { clip: "point", mood: "happy" };
    case "CELEBRATING":
      return { clip: "celebrate", mood: "celebrating" };
    case "DANCING":
      return { clip: "dance", mood: "excited" };
    case "HEART":
      return { clip: "heart", mood: "heart-eyes" };
    case "WALKING":
      return { clip: "walk", mood: "happy" };
    case "TURNING":
      return { clip: "turn", mood: "happy" };
    case "HIDING":
      return { clip: "hide", mood: "winking" };
    case "OFFLINE":
    case "ERROR":
      return { clip: "idle", mood: "concerned" };
    default:
      return { clip: "idle", mood: "happy" };
  }
}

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
  const [hologramMode, setHologramMode] = useState(false);
  const [turntable, setTurntable] = useState<TurntableMode>("off");
  const timerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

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

  useEffect(() => clearTimers, [clearTimers]);

  const isModeB =
    state !== "HIDDEN" &&
    state !== "PEEKING" &&
    state !== "MINIMIZED" &&
    state !== "HIDING";

  /** Mode A (Peeking) -> Mode B (Active Full-Body 3D Robot) */
  const activateFullBody = useCallback(() => {
    if (state === "HIDING") return;
    clearTimers();
    setState("CLICKED");
    timerRef.current = window.setTimeout(() => {
      setState("APPEARING");
      timerRef.current = window.setTimeout(() => {
        setState("IDLE");
      }, 650);
    }, 180);
  }, [state, clearTimers]);

  /** Mode B -> Mode A (Walk/turn/hide -> relocate to different safe anchor -> peek) */
  const returnToPeeking = useCallback(
    (mode: "minimize" | "repeek" = "repeek") => {
      if (state === "HIDING") return;
      clearTimers();
      setState("HIDING");
      timerRef.current = window.setTimeout(() => {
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
          setState("PEEKING");
        }
      }, 520);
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

  const triggerGesture = useCallback(
    (
      gesture:
        | "GREETING"
        | "LISTENING"
        | "THINKING"
        | "SPEAKING"
        | "POINTING"
        | "EXPLAINING"
        | "PRESENTING"
        | "VICTORY"
        | "CELEBRATING"
        | "DANCING"
        | "HEART"
        | "THUMBS_UP"
        | "NODDING"
        | "CONFUSED"
        | "SAD"
        | "ANGRY"
        | "WALKING"
        | "TURNING"
        | "OFFLINE"
        | "ERROR"
        | "IDLE",
      autoReturnMs?: number,
    ) => {
      clearTimers();
      setState(gesture);
      if (autoReturnMs) {
        timerRef.current = window.setTimeout(() => {
          setState("IDLE");
        }, autoReturnMs);
      }
    },
    [clearTimers],
  );

  return {
    state,
    isModeB,
    currentAnchor,
    viewportWidth,
    hologramMode,
    setHologramMode,
    turntable,
    setTurntable,
    activateFullBody,
    returnToPeeking,
    restoreFromMinimized,
    triggerGesture,
  };
}
