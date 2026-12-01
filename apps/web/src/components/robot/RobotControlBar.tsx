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

  const pillBase =
    "rounded-full px-2 py-0.5 text-[10px] font-semibold border transition-colors";
  const pillIdle =
    "bg-[#071B49]/90 text-[#8DEEFF] border-[#00C9F5]/30 hover:border-[#00C9F5]";
  const pillGold =
    "bg-[#071B49]/90 text-[#FFD86B] border-[#F5B928]/35 hover:border-[#F5B928]";
  const pillActive = "bg-[#00C9F5] text-[#06112F] border-[#8DEEFF]";

  return (
    <div className="w-full space-y-1.5">
      {/* Row 1: Primary Modes & 360° Turntable */}
      <div className="flex flex-wrap justify-center items-center gap-1">
        <button
          type="button"
          onClick={() => triggerGesture("PRESENTING", 2400)}
          className={`${pillBase} ${state === "PRESENTING" ? pillActive : pillIdle}`}
        >
          Present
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
      </div>

      {/* Row 2: Action Animations */}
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
          onClick={() => triggerGesture("WALKING", 2200)}
          className={`${pillBase} ${state === "WALKING" ? pillActive : pillIdle}`}
        >
          Walk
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
          onClick={() => triggerGesture("CELEBRATING", 2000)}
          className={`${pillBase} ${state === "CELEBRATING" ? pillActive : pillGold}`}
        >
          Celebrate
        </button>
        <button
          type="button"
          onClick={() => triggerGesture("HEART", 2200)}
          className={`${pillBase} ${state === "HEART" ? pillActive : pillIdle}`}
        >
          Heart
        </button>
      </div>

      {/* Row 3 (optional precision angles on non-compact stage) */}
      {!compact && (
        <div className="flex flex-wrap justify-center items-center gap-1 pt-0.5">
          {ANGLES.map((a) => (
            <button
              key={String(a.value)}
              type="button"
              onClick={() =>
                setTurntable(turntable === a.value ? "off" : a.value)
              }
              className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold border transition-colors ${
                turntable === a.value
                  ? "bg-[#087BEE] text-white border-[#00C9F5]"
                  : "bg-[#06112F]/70 text-[#8FA6CF] border-[#00C9F5]/20 hover:text-[#8DEEFF]"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
