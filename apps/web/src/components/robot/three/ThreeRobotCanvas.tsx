import { useEffect, useState } from "react";
import {
  DANCE_SEQUENCE,
  ROBOT_SPRITE_MAP,
  WALK_SEQUENCE,
  getTurnaroundSprite,
} from "../robotAssets";
import type { RobotFaceMood } from "./robotFaceTexture";

export type RobotAnimationClip =
  | "appear"
  | "idle"
  | "walk"
  | "turn"
  | "wave"
  | "point"
  | "presenting"
  | "victory"
  | "dance"
  | "heart"
  | "thumbsUp"
  | "nod"
  | "thinking"
  | "explain"
  | "celebrate"
  | "hide";

export type TurntableMode = "off" | "auto" | 0 | 45 | 90 | 180;

interface ThreeRobotCanvasProps {
  clip: RobotAnimationClip;
  faceMood: RobotFaceMood;
  hologramMode?: boolean;
  turntable?: TurntableMode;
  className?: string;
  onWebGLUnavailable?: () => void;
}

const TURN_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Finora V2 Holographic Sprite Stage.
 * Renders the approved transparent finora-v2 character sprites with smooth
 * sprite-sequence playback (dance, walk, 360° turnaround), expression mapping,
 * holographic projection ring, and reduced-motion accessibility.
 */
export default function ThreeRobotCanvas({
  clip,
  faceMood,
  hologramMode = false,
  turntable = "off",
  className = "",
}: ThreeRobotCanvasProps) {
  const [seqIndex, setSeqIndex] = useState(0);
  const [turnIndex, setTurnIndex] = useState(0);

  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Multi-frame sprite sequence for dance and walk clips
  useEffect(() => {
    if (reducedMotion || (clip !== "dance" && clip !== "walk")) {
      setSeqIndex(0);
      return;
    }
    const len = clip === "dance" ? DANCE_SEQUENCE.length : WALK_SEQUENCE.length;
    const id = window.setInterval(
      () => setSeqIndex((i) => (i + 1) % len),
      clip === "dance" ? 380 : 360,
    );
    return () => window.clearInterval(id);
  }, [clip, reducedMotion]);

  // 360° turnaround sequence
  useEffect(() => {
    if (turntable !== "auto" || reducedMotion) {
      setTurnIndex(0);
      return;
    }
    const id = window.setInterval(
      () => setTurnIndex((i) => (i + 1) % TURN_ANGLES.length),
      550,
    );
    return () => window.clearInterval(id);
  }, [turntable, reducedMotion]);

  // Select appropriate transparent PNG from finora-v2 library
  let spriteSrc = ROBOT_SPRITE_MAP.idle.src;
  let spriteAlt = "Finora AI Companion";

  if (turntable === "auto") {
    const angle = TURN_ANGLES[turnIndex];
    spriteSrc = getTurnaroundSprite(angle);
    spriteAlt = `Finora AI (${angle}°)`;
  } else if (typeof turntable === "number") {
    spriteSrc = getTurnaroundSprite(turntable);
    spriteAlt = `Finora AI (${turntable}°)`;
  } else if (clip === "dance") {
    spriteSrc = DANCE_SEQUENCE[seqIndex % DANCE_SEQUENCE.length];
    spriteAlt = "Finora AI Dancing";
  } else if (clip === "walk") {
    spriteSrc = WALK_SEQUENCE[seqIndex % WALK_SEQUENCE.length];
    spriteAlt = "Finora AI Walking";
  } else if (clip === "appear") {
    spriteSrc = ROBOT_SPRITE_MAP.greeting.src;
    spriteAlt = "Finora AI Appearing";
  } else if (clip === "wave") {
    spriteSrc = ROBOT_SPRITE_MAP.waving.src;
    spriteAlt = "Finora AI Waving";
  } else if (clip === "point") {
    spriteSrc = ROBOT_SPRITE_MAP.pointing.src;
    spriteAlt = "Finora AI Pointing";
  } else if (clip === "presenting") {
    spriteSrc = ROBOT_SPRITE_MAP.presenting.src;
    spriteAlt = "Finora AI Presenting";
  } else if (clip === "victory") {
    spriteSrc = ROBOT_SPRITE_MAP.victory.src;
    spriteAlt = "Finora AI Victory";
  } else if (clip === "celebrate") {
    spriteSrc = ROBOT_SPRITE_MAP.celebrating.src;
    spriteAlt = "Finora AI Celebrating";
  } else if (clip === "thumbsUp") {
    spriteSrc = ROBOT_SPRITE_MAP["thumbs-up"].src;
    spriteAlt = "Finora AI Thumbs Up";
  } else if (clip === "heart") {
    spriteSrc = ROBOT_SPRITE_MAP["heart-hands"].src;
    spriteAlt = "Finora AI Heart Hands";
  } else if (clip === "thinking") {
    spriteSrc = ROBOT_SPRITE_MAP["thinking-pose"].src;
    spriteAlt = "Finora AI Thinking";
  } else if (clip === "explain") {
    spriteSrc = ROBOT_SPRITE_MAP.speaking.src;
    spriteAlt = "Finora AI Speaking";
  } else if (clip === "hide") {
    spriteSrc = ROBOT_SPRITE_MAP.hiding.src;
    spriteAlt = "Finora AI Hiding";
  } else if (faceMood !== "happy" && faceMood in ROBOT_SPRITE_MAP) {
    const entry = ROBOT_SPRITE_MAP[faceMood as keyof typeof ROBOT_SPRITE_MAP];
    spriteSrc = entry.src;
    spriteAlt = `Finora AI (${entry.label})`;
  }

  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-end pt-3 pb-4 px-4 select-none overflow-hidden ${className}`}
      aria-label={spriteAlt}
      data-robot-sprite={spriteSrc}
    >
      {/* Restrained cyan ambient stage illumination */}
      <div
        aria-hidden="true"
        className="absolute inset-x-4 bottom-5 top-2 rounded-full pointer-events-none"
        style={{
          background: hologramMode
            ? "radial-gradient(circle at 50% 48%, rgba(0, 201, 245, 0.26) 0%, rgba(8, 123, 238, 0.08) 48%, transparent 72%)"
            : "radial-gradient(circle at 50% 48%, rgba(0, 201, 245, 0.16) 0%, rgba(8, 123, 238, 0.08) 46%, transparent 72%)",
        }}
      />

      {/* Character Sprite (complete, unclipped, original proportions) */}
      <img
        key={spriteSrc}
        src={spriteSrc}
        alt={spriteAlt}
        className={`relative z-10 max-h-[78%] max-w-[92%] w-auto object-contain transition-all duration-300 animate-fade-in ${
          reducedMotion ? "" : "finora-robot-bob"
        }`}
        style={{
          filter: hologramMode
            ? "brightness(1.16) saturate(1.4) hue-rotate(-6deg) drop-shadow(0 0 18px rgba(0, 201, 245, 0.68))"
            : "drop-shadow(0 14px 24px rgba(3, 10, 28, 0.62))",
          opacity: hologramMode ? 0.86 : 1,
        }}
      />

      {/* Hologram scanline overlay when Hologram Mode is active */}
      {hologramMode && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-20 pointer-events-none opacity-30"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, transparent, transparent 4px, rgba(0, 201, 245, 0.35) 5px)",
          }}
        />
      )}

      {/* Subtle Dual-Ring Holographic Circular Platform */}
      <div
        aria-hidden="true"
        className="relative z-0 -mt-2 w-48 max-w-[82%] h-7 rounded-[100%] border flex items-center justify-center pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0, 201, 245, 0.32) 0%, rgba(8, 123, 238, 0.12) 62%, transparent 100%)",
          borderColor: "rgba(0, 201, 245, 0.55)",
          boxShadow: "0 0 22px rgba(0, 201, 245, 0.32), inset 0 0 12px rgba(141, 238, 255, 0.18)",
        }}
      >
        <div
          className="w-32 max-w-[68%] h-3.5 rounded-[100%] border flex items-center justify-center"
          style={{ borderColor: "rgba(141, 238, 255, 0.45)" }}
        >
          <div className="w-16 h-1.5 rounded-[100%] bg-[#06112F]/60 blur-[2px]" />
        </div>
      </div>
    </div>
  );
}
