import type { FinancialPageContext } from "../../context/FinancialContextProvider";

interface ContextualExplanationCardProps {
  pageContext: FinancialPageContext;
  onOpenChat: () => void;
  onDismiss: () => void;
}

export function ContextualExplanationCard({
  pageContext,
  onOpenChat,
  onDismiss,
}: ContextualExplanationCardProps) {
  return (
    <div
      className="w-64 sm:w-72 rounded-2xl p-3.5 border shadow-2xl finora-robot-enter"
      style={{
        background: "var(--bg-surface-elevated)",
        borderColor: "rgba(0, 201, 245, 0.35)",
        boxShadow: "0 14px 36px rgba(6, 17, 47, 0.42)",
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#00C9F5]">
          Finora AI · {pageContext.pageTitle}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss tip"
          className="text-xs px-1 rounded hover:bg-white/10"
          style={{ color: "var(--text-muted)" }}
        >
          ✕
        </button>
      </div>
      <p className="text-xs leading-relaxed mb-2.5" style={{ color: "var(--text-secondary)" }}>
        {pageContext.summary}
      </p>
      <button
        type="button"
        onClick={onOpenChat}
        className="w-full rounded-xl py-1.5 px-3 text-xs font-semibold text-white transition-all"
        style={{
          background: "linear-gradient(135deg, #0757C8, #087BEE, #00C9F5)",
        }}
      >
        Ask Finora AI about this page
      </button>
    </div>
  );
}
