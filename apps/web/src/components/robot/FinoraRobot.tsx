import { useEffect, useState } from "react";
import {
  useFinancialContext,
  type RobotExpression,
} from "../../context/FinancialContextProvider";
import { ContextualExplanationCard } from "./ContextualExplanationCard";
import { RobotAssistantPanel } from "./RobotAssistantPanel";
import { RobotLauncher } from "./RobotLauncher";
import { ROBOT_SPRITE_MAP, type RobotSpriteKey } from "./robotAssets";
import { useRobotStateMachine } from "./useRobotStateMachine";

const PANEL_STATES = new Set([
  "PANEL_OPEN",
  "THINKING",
  "ANSWERING",
  "PRESENTING",
  "OFFLINE",
  "ERROR",
]);

export function FinoraRobot() {
  const { pageContext } = useFinancialContext();
  const {
    state,
    currentAnchor,
    viewportWidth,
    isBlinking,
    openPanel,
    hideAndRelocate,
    restoreFromMinimized,
    setAiActivityState,
  } = useRobotStateMachine();

  const [tipOpen, setTipOpen] = useState(false);
  const [expression, setExpression] = useState<RobotExpression>(
    pageContext.recommendedExpression,
  );

  useEffect(() => {
    setExpression(pageContext.recommendedExpression);
    setTipOpen(false);
  }, [pageContext.route, pageContext.recommendedExpression]);

  if (state === "MINIMIZED") {
    return <RobotLauncher onRestore={restoreFromMinimized} />;
  }

  const isPanelOpen = PANEL_STATES.has(state);

  if (isPanelOpen) {
    const panelSpriteKey: RobotSpriteKey =
      state === "THINKING"
        ? "thinking"
        : state === "OFFLINE" || state === "ERROR"
          ? "surprised"
          : state === "PRESENTING" || state === "ANSWERING"
            ? "presenting"
            : "peeking-left";
    const panelSprite = ROBOT_SPRITE_MAP[panelSpriteKey];

    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-end gap-0 pointer-events-none">
        {/* Robot peeking beside the left edge of the open assistant panel */}
        <div className="hidden sm:block relative -mr-3 mb-4 z-10 pointer-events-none select-none">
          <img
            src={panelSprite.src}
            alt={`Finora AI (${panelSprite.label})`}
            className="h-36 w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,201,245,0.28)] finora-robot-peek-idle"
          />
        </div>
        <div className="pointer-events-auto relative z-20">
          <RobotAssistantPanel
            pageContext={pageContext}
            expression={expression}
            onExpressionChange={(expr) => {
              setExpression(expr);
              if (expr === "thinking") setAiActivityState("THINKING");
              else if (expr === "surprised") setAiActivityState("OFFLINE");
              else if (expr === "presenting") setAiActivityState("PRESENTING");
              else setAiActivityState("ANSWERING");
            }}
            onClose={() => hideAndRelocate("repeek")}
            onHideRobot={() => hideAndRelocate("minimize")}
          />
        </div>
      </div>
    );
  }

  // Choose sprite & CSS animation class for current peeking anchor
  const isRightPeek = currentAnchor.orientation === "peek-from-right";
  const peekSpriteKey: RobotSpriteKey = isBlinking
    ? "winking"
    : isRightPeek
      ? "peeking-left"
      : "front-right";
  const peekSprite = ROBOT_SPRITE_MAP[peekSpriteKey];

  const motionClass =
    state === "PEEKING"
      ? isRightPeek
        ? "finora-robot-peek-in-left"
        : "finora-robot-peek-in-right"
      : state === "HIDING"
        ? isRightPeek
          ? "finora-robot-hide-left"
          : "finora-robot-hide-right"
        : "finora-robot-peek-idle";

  const isMobile = viewportWidth < 640;

  return (
    <div
      style={{
        position: "fixed",
        ...currentAnchor.style,
        zIndex: currentAnchor.zIndex,
      }}
      className="pointer-events-none select-none"
      data-robot-state={state}
      data-robot-anchor-id={currentAnchor.id}
    >
      {/* Contextual tooltip bubble */}
      {tipOpen && state === "IDLE" && (
        <div
          className={`pointer-events-auto mb-2 ${
            isRightPeek ? "mr-3 flex justify-end" : "ml-6 flex justify-start"
          }`}
        >
          <ContextualExplanationCard
            pageContext={pageContext}
            onOpenChat={() => {
              setTipOpen(false);
              openPanel();
            }}
            onDismiss={() => setTipOpen(false)}
          />
        </div>
      )}

      {/* Peeking Robot Sprite — no circular box, genuinely peeks from edge/panel */}
      <div className="pointer-events-auto relative group flex items-center">
        {/* Hover / focus controls */}
        <div
          className={`absolute -top-7 ${
            isRightPeek ? "right-2" : "left-6"
          } flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-20`}
        >
          <button
            type="button"
            onClick={() => setTipOpen((p) => !p)}
            title="Show page insight"
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#06112F]/90 text-[#8DEEFF] border border-[#00C9F5]/40 shadow"
          >
            Tip
          </button>
          <button
            type="button"
            onClick={() => hideAndRelocate("repeek")}
            title="Peek from another panel"
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#06112F]/90 text-[#FFD86B] border border-[#F5B928]/40 shadow"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => hideAndRelocate("minimize")}
            aria-label="Hide Finora AI Robot"
            title="Hide Finora AI Robot"
            className="h-5 w-5 rounded-full bg-[#06112F]/90 text-[#8DEEFF] border border-[#00C9F5]/40 text-[10px] font-bold flex items-center justify-center shadow"
          >
            ✕
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setTipOpen(false);
            openPanel();
          }}
          aria-label="Open Finora AI Assistant"
          className={`relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9F5] rounded-2xl transition-transform hover:scale-105 ${motionClass}`}
        >
          <img
            src={peekSprite.src}
            alt={`Finora AI Robot (${peekSprite.label})`}
            className={`${
              isMobile ? "h-24" : "h-32 sm:h-36"
            } w-auto object-contain drop-shadow-[0_10px_24px_rgba(0,201,245,0.28)]`}
          />
        </button>
      </div>
    </div>
  );
}
