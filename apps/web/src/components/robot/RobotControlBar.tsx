import { useState } from "react";
import { useRobotCompanion } from "../../context/RobotContext";
import type { TurntableMode } from "./three/ThreeRobotCanvas";

const ANGLES: Array<{ label: string; value: TurntableMode }> = [
  { label: "0°", value: 0 },
  { label: "45°", value: 45 },
  { label: "90°", value: 90 },
  { label: "180°", value: 180 },
  { label: "360°", value: "auto" },
];

export function RobotControlBar({ compact = false }: { compact?: boolean }) {
  const {
    state,
    hologramMode,
    setHologramMode,
    turntable,
    setTurntable,
    triggerGesture,
  } = useRobotCompanion();
  const [showMore, setShowMore] = useState(false);

  const pillBase =
    "rounded-full px-2.5 py-1 text-[10px] font-semibold border transition-all duration-200 min-h-[28px] inline-flex items-center justify-center";
  const pillIdle =
    "bg-[#071B49]/80 text-[#8DEEFF] border-[#00C9F5]/25 hover:border-[#00C9F5]/70 hover:bg-[#0B2563]/90";
  const pillGold =
    "bg-[#071B49]/80 text-[#FFD86B] border-[#F5B928]/30 hover:border-[#F5B928]/80 hover:bg-[#0B2563]/90";
  const pillActive = "bg-[#00C9F5] text-[#06112F] border-[#8DEEFF] shadow-sm";

  return (
    <div className="w-full space-y-2">
      {/* Primary Signature States & Modes */}
      <div className="flex flex-wrap justify-center items-center gap-1.5">
        <button
          type="button"
          onClick={() => triggerGesture("IDLE")}
          className={`${pillBase} ${state === "IDLE" || state === "PEEKING" || state === "STANDING" ? pillActive : pillIdle}`}
        >
          Idle
        </button>
        <button
          type="button"
          onClick={() => triggerGesture("THINKING", 2600)}
          className={`${pillBase} ${state === "THINKING" ? pillActive : pillIdle}`}
        >
          Think
        </button>
        <button
          type="button"
          onClick={() => triggerGesture("PRESENTING", 2600)}
          className={`${pillBase} ${state === "PRESENTING" ? pillActive : pillIdle}`}
        >
          Present
        </button>
        <button
          type="button"
          onClick={() => triggerGesture("CELEBRATING", 2400)}
          className={`${pillBase} ${state === "CELEBRATING" ? pillActive : pillGold}`}
        >
          Celebrate
        </button>
        <button
          type="button"
          onClick={() => setHologramMode(!hologramMode)}
          className={`${pillBase} ${hologramMode ? pillActive : pillIdle}`}
        >
          Holo
        </button>
        <button
          type="button"
          onClick={() => setTurntable(turntable === "auto" ? "off" : "auto")}
          className={`${pillBase} ${turntable === "auto" ? "bg-[#087BEE] text-white border-[#00C9F5]" : pillIdle}`}
        >
          360°
        </button>
        {!compact && (
          <button
            type="button"
            onClick={() => setShowMore((p) => !p)}
            aria-expanded={showMore}
            className={`${pillBase} bg-transparent text-[#8FA6CF] border-[#8FA6CF]/25 hover:text-white hover:border-[#00C9F5]/40`}
          >
            {showMore ? "Less" : "More"}
          </button>
        )}
      </div>

      {/* Expandable Secondary Gestures & Angles */}
      {!compact && showMore && (
        <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex flex-wrap justify-center items-center gap-1">
            <button
              type="button"
              onClick={() => triggerGesture("GREETING", 2000)}
              className={`${pillBase} ${state === "GREETING" ? pillActive : pillIdle}`}
            >
              Wave
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("THUMBS_UP", 2000)}
              className={`${pillBase} ${state === "THUMBS_UP" ? pillActive : pillIdle}`}
            >
              Thumbs Up
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("POINTING", 2200)}
              className={`${pillBase} ${state === "POINTING" ? pillActive : pillGold}`}
            >
              Point
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("DANCING", 2800)}
              className={`${pillBase} ${state === "DANCING" ? pillActive : pillIdle}`}
            >
              Dance
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("VICTORY", 2200)}
              className={`${pillBase} ${state === "VICTORY" ? pillActive : pillGold}`}
            >
              Victory
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("HEART", 2200)}
              className={`${pillBase} ${state === "HEART" ? pillActive : pillIdle}`}
            >
              Heart
            </button>
          </div>
          <div className="flex flex-wrap justify-center items-center gap-1">
            {ANGLES.map((a) => (
              <button
                key={String(a.value)}
                type="button"
                onClick={() =>
                  setTurntable(turntable === a.value ? "off" : a.value)
                }
                className={`rounded-md px-2 py-0.5 text-[9px] font-semibold border transition-colors ${
                  turntable === a.value
                    ? "bg-[#087BEE] text-white border-[#00C9F5]"
                    : "bg-[#06112F]/70 text-[#8FA6CF] border-[#00C9F5]/20 hover:text-[#8DEEFF]"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
