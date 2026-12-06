import { Suspense, lazy, useState } from "react";
import { useLocation } from "react-router-dom";
import { useFinancialContext } from "../../context/FinancialContextProvider";
import { useRobotCompanion } from "../../context/RobotContext";
import { ContextualExplanationCard } from "./ContextualExplanationCard";
import { RobotAssistantPanel } from "./RobotAssistantPanel";
import { RobotControlBar } from "./RobotControlBar";
import { RobotLauncher } from "./RobotLauncher";
import { mapStateTo3DClip } from "./useRobotStateMachine";

const ThreeRobotCanvas = lazy(() => import("./three/ThreeRobotCanvas"));

export function FinoraRobot() {
  const { pathname } = useLocation();
  const { pageContext } = useFinancialContext();
  const {
    state,
    isModeB,
    currentAnchor,
    viewportWidth,
    hologramMode,
    turntable,
    activateFullBody,
    returnToPeeking,
    restoreFromMinimized,
    triggerGesture,
  } = useRobotCompanion();

  const [tipOpen, setTipOpen] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  // On Desktop Dashboard ("/"), the docked right-hand Finora AI Assistant + 3D Robot stage
  // renders Mode B directly inside the 3-column command center when active.
  const isDashboardDesktop = pathname === "/dashboard" && viewportWidth >= 1280;

  if (state === "MINIMIZED") {
    return <RobotLauncher onRestore={restoreFromMinimized} />;
  }

  // On the Dashboard ("/"), the dedicated AI Companion Stage renders directly inside
  // the Dashboard layout so the full robot is always visible without right-edge clipping.
  if (pathname === "/dashboard" && !isModeB) {
    return null;
  }

  // MODE B: Active Full-Body 3D Robot + Assistant Panel
  if (isModeB) {
    if (isDashboardDesktop) {
      // Rendered inside Dashboard's dedicated right-hand AI Command Column
      return null;
    }

    // On Dashboard (<1280px), Dashboard already renders the dedicated AI Companion Stage,
    // so only render the floating chat panel without duplicating the robot stage or controls.
    if (pathname === "/") {
      return (
        <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 left-4 sm:left-auto z-50 flex justify-end pointer-events-auto">
          <RobotAssistantPanel
            pageContext={pageContext}
            onStateChange={(next) => {
              if (next === "listening") triggerGesture("LISTENING");
              else if (next === "thinking") triggerGesture("THINKING");
              else if (next === "pointing") triggerGesture("POINTING", 2600);
              else if (next === "speaking") triggerGesture("SPEAKING", 3500);
              else if (next === "offline") triggerGesture("OFFLINE");
              else triggerGesture("IDLE");
            }}
            onClose={() => returnToPeeking("repeek")}
            onHideRobot={() => returnToPeeking("minimize")}
          />
        </div>
      );
    }

    const { clip, mood } = mapStateTo3DClip(state);

    return (
      <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-50 flex items-end gap-2 pointer-events-none">
        {/* Full-Body 3D Robot standing on holographic pad beside the panel */}
        <div
          className="hidden sm:flex flex-col items-center pointer-events-auto relative"
          data-robot-mode="active-3d"
          data-robot-state={state}
        >
          <div className="w-52 h-64 relative">
            {webglFallback ? (
              <div className="w-full h-full flex flex-col items-center justify-center">
                <img
                  src="/assets/robot/finora-v2/turnaround/front.png"
                  alt="Finora AI Robot (2D Fallback)"
                  className="h-48 w-auto object-contain finora-robot-bob"
                />
                <span className="text-[9px] text-[#8DEEFF] opacity-80">
                  2D Fallback
                </span>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="w-full h-full flex items-center justify-center text-[11px] text-[#8DEEFF]">
                    Loading 3D...
                  </div>
                }
              >
                <ThreeRobotCanvas
                  clip={clip}
                  faceMood={mood}
                  hologramMode={hologramMode}
                  turntable={turntable}
                  onWebGLUnavailable={() => setWebglFallback(true)}
                />
              </Suspense>
            )}
          </div>
          <div className="w-[240px] -mt-1">
            <RobotControlBar compact />
          </div>
        </div>

        {/* Assistant Conversation Panel */}
        <div className="pointer-events-auto">
          <RobotAssistantPanel
            pageContext={pageContext}
            onStateChange={(next) => {
              if (next === "listening") triggerGesture("LISTENING");
              else if (next === "thinking") triggerGesture("THINKING");
              else if (next === "pointing") triggerGesture("POINTING", 2600);
              else if (next === "speaking") triggerGesture("SPEAKING", 3500);
              else if (next === "offline") triggerGesture("OFFLINE");
              else triggerGesture("IDLE");
            }}
            onClose={() => returnToPeeking("repeek")}
            onHideRobot={() => returnToPeeking("minimize")}
          />
        </div>
      </div>
    );
  }

  // MODE A: Hidden / Peeking (Exclusively uses peeking-left.png!)
  const isRightPeek = currentAnchor.orientation === "peek-from-right";
  const motionClass =
    state === "HIDING"
      ? isRightPeek
        ? "finora-robot-hide-left"
        : "finora-robot-hide-right"
      : isRightPeek
        ? "finora-robot-peek-in-left"
        : "finora-robot-peek-in-right";

  const isMobile = viewportWidth < 640;

  return (
    <div
      style={{
        position: "fixed",
        ...currentAnchor.style,
        zIndex: currentAnchor.zIndex,
      }}
      className="pointer-events-none select-none"
      data-robot-mode="peeking"
      data-robot-state={state}
      data-robot-anchor-id={currentAnchor.id}
    >
      {tipOpen && state === "PEEKING" && (
        <div
          className={`pointer-events-auto mb-2 ${
            isRightPeek ? "mr-3 flex justify-end" : "ml-6 flex justify-start"
          }`}
        >
          <ContextualExplanationCard
            pageContext={pageContext}
            onOpenChat={() => {
              setTipOpen(false);
              activateFullBody();
            }}
            onDismiss={() => setTipOpen(false)}
          />
        </div>
      )}

      <div className="pointer-events-auto relative group flex items-center">
        <div
          className={`absolute -top-7 ${
            isRightPeek ? "right-2" : "left-6"
          } flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-20`}
        >
          <button
            type="button"
            onClick={() => setTipOpen((p) => !p)}
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#06112F]/90 text-[#8DEEFF] border border-[#00C9F5]/40 shadow"
          >
            Tip
          </button>
          <button
            type="button"
            onClick={() => returnToPeeking("repeek")}
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#06112F]/90 text-[#FFD86B] border border-[#F5B928]/40 shadow"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => returnToPeeking("minimize")}
            aria-label="Hide Finora AI Robot"
            className="h-5 w-5 rounded-full bg-[#06112F]/90 text-[#8DEEFF] border border-[#00C9F5]/40 text-[10px] font-bold flex items-center justify-center shadow"
          >
            ✕
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setTipOpen(false);
            activateFullBody();
          }}
          aria-label="Wake Finora 3D AI Companion"
          className={`relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9F5] rounded-2xl transition-transform hover:scale-105 ${motionClass}`}
        >
          <img
            src="/assets/robot/peeking-left.png"
            alt="Finora AI Robot Peeking"
            className={`${
              isMobile ? "h-20" : "h-32 sm:h-36"
            } w-auto object-contain finora-robot-peek-idle drop-shadow-[0_10px_24px_rgba(0,201,245,0.28)] ${
              isRightPeek ? "" : "-scale-x-100"
            }`}
          />
        </button>
      </div>
    </div>
  );
}
