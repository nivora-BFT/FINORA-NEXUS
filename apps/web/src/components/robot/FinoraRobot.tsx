import { useEffect, useState } from "react";
import {
  useFinancialContext,
  type RobotExpression,
} from "../../context/FinancialContextProvider";
import { ContextualExplanationCard } from "./ContextualExplanationCard";
import { RobotAssistantPanel } from "./RobotAssistantPanel";
import { RobotLauncher } from "./RobotLauncher";
import { ROBOT_SPRITE_MAP } from "./robotAssets";

const HIDDEN_STORAGE_KEY = "finora-robot-hidden";

export function FinoraRobot() {
  const { pageContext } = useFinancialContext();
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(HIDDEN_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [panelOpen, setPanelOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [expression, setExpression] = useState<RobotExpression>(
    pageContext.recommendedExpression,
  );

  useEffect(() => {
    setExpression(pageContext.recommendedExpression);
    setTipOpen(false);
  }, [pageContext.route, pageContext.recommendedExpression]);

  const setRobotHidden = (next: boolean) => {
    setHidden(next);
    if (next) {
      setPanelOpen(false);
      setTipOpen(false);
    }
    try {
      window.localStorage.setItem(HIDDEN_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  };

  if (hidden) {
    return <RobotLauncher onRestore={() => setRobotHidden(false)} />;
  }

  const sprite = ROBOT_SPRITE_MAP[expression] ?? ROBOT_SPRITE_MAP.happy;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 pointer-events-none">
      {panelOpen && (
        <div className="pointer-events-auto">
          <RobotAssistantPanel
            pageContext={pageContext}
            expression={expression}
            onExpressionChange={setExpression}
            onClose={() => setPanelOpen(false)}
            onHideRobot={() => setRobotHidden(true)}
          />
        </div>
      )}

      {!panelOpen && tipOpen && (
        <div className="pointer-events-auto">
          <ContextualExplanationCard
            pageContext={pageContext}
            onOpenChat={() => {
              setTipOpen(false);
              setPanelOpen(true);
            }}
            onDismiss={() => setTipOpen(false)}
          />
        </div>
      )}

      <div className="pointer-events-auto relative flex items-center gap-2">
        {!panelOpen && (
          <button
            type="button"
            onClick={() => setTipOpen((prev) => !prev)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border shadow-lg transition-all hover:border-[#00C9F5]"
            style={{
              background: "var(--bg-surface-solid)",
              borderColor: "rgba(0, 201, 245, 0.3)",
              color: "var(--text-primary)",
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#00C9F5]" />
            {pageContext.pageTitle}
          </button>
        )}

        <div className="relative group">
          <button
            type="button"
            onClick={() => setRobotHidden(true)}
            aria-label="Hide Finora AI Robot"
            title="Hide Finora AI Robot"
            className="absolute -top-1.5 -right-1.5 z-10 h-5 w-5 rounded-full bg-[#06112F] text-[#8DEEFF] border border-[#00C9F5]/40 text-[10px] font-bold flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          >
            ✕
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((prev) => !prev)}
            aria-label={
              panelOpen
                ? "Close Finora AI Assistant"
                : "Open Finora AI Assistant"
            }
            className="relative h-16 w-16 sm:h-[72px] sm:w-[72px] rounded-2xl p-1.5 flex items-center justify-center border transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#00C9F5]"
            style={{
              background:
                "linear-gradient(145deg, rgba(6, 17, 47, 0.92), rgba(7, 87, 200, 0.35))",
              borderColor: "rgba(0, 201, 245, 0.45)",
              boxShadow:
                "0 12px 30px rgba(6, 17, 47, 0.45), 0 0 22px rgba(0, 201, 245, 0.22)",
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl border border-[#00C9F5]/30 finora-robot-ring pointer-events-none"
            />
            <img
              src={sprite.src}
              alt={`Finora AI Robot (${sprite.label})`}
              className="h-full w-full object-contain finora-robot-bob select-none"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
