import { useState, type FormEvent } from "react";
import type {
  FinancialPageContext,
  RobotExpression,
} from "../../context/FinancialContextProvider";
import { sendAiChat } from "../../lib/api";
import { ROBOT_SPRITE_MAP } from "./robotAssets";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta?: string;
}

interface RobotAssistantPanelProps {
  pageContext: FinancialPageContext;
  expression: RobotExpression;
  onExpressionChange: (expr: RobotExpression) => void;
  onClose: () => void;
  onHideRobot: () => void;
}

export function RobotAssistantPanel({
  pageContext,
  expression,
  onExpressionChange,
  onClose,
  onHideRobot,
}: RobotAssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();

  const sprite = ROBOT_SPRITE_MAP[expression] ?? ROBOT_SPRITE_MAP.happy;

  async function askQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    onExpressionChange("thinking");

    try {
      const res = await sendAiChat({
        message: trimmed,
        conversationId,
        persistHistory: true,
        pageContext: {
          route: pageContext.route,
          pageTitle: pageContext.pageTitle,
          summary: pageContext.summary,
          highlights: pageContext.highlights,
        },
      });
      if (res.conversationId) {
        setConversationId(res.conversationId);
      }
      onExpressionChange(res.connected ? "presenting" : "surprised");
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          meta: res.connected
            ? `${res.model} · ${res.sources.portfolioBasis}`
            : `Offline fallback · ${res.sources.portfolioBasis}`,
        },
      ]);
    } catch (err) {
      onExpressionChange("surprised");
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? `Could not reach Finora AI (${err.message}).`
              : "Could not reach Finora AI.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askQuestion(input);
  }

  return (
    <div
      className="w-[calc(100vw-2rem)] sm:w-[390px] max-h-[75vh] flex flex-col rounded-2xl border overflow-hidden shadow-2xl finora-robot-enter"
      style={{
        background: "var(--bg-surface-solid)",
        borderColor: "rgba(0, 201, 245, 0.38)",
        boxShadow: "0 20px 56px rgba(6, 17, 47, 0.55)",
      }}
      role="dialog"
      aria-label="Finora AI Assistant"
    >
      {/* Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 border-b"
        style={{
          background: "linear-gradient(135deg, #06112F 0%, #071B49 60%, #0757C8 100%)",
          borderColor: "rgba(0, 201, 245, 0.28)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-[#F4F8FF]/95 p-1 flex items-center justify-center flex-shrink-0">
            <img
              src={sprite.src}
              alt="Finora AI"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              Finora AI Companion
            </p>
            <p className="text-[10px] text-[#8DEEFF] truncate">
              Context: {pageContext.pageTitle} · {sprite.label}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={onHideRobot}
            title="Hide robot companion"
            className="rounded-lg px-2 py-1 text-[11px] font-medium text-[#8DEEFF] hover:bg-white/10"
          >
            Hide
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize assistant panel"
            title="Minimize assistant panel"
            className="rounded-lg px-2 py-1 text-xs font-bold text-white hover:bg-white/10"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Live Page Context Pills */}
      {pageContext.highlights.length > 0 && (
        <div
          className="px-3.5 py-2 border-b flex flex-wrap gap-1.5"
          style={{
            background: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {pageContext.highlights.slice(0, 3).map((item) => (
            <span
              key={item}
              className="text-[10px] font-medium px-2 py-0.5 rounded-full border"
              style={{
                borderColor: "rgba(0, 201, 245, 0.25)",
                color: "var(--text-secondary)",
              }}
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[210px] max-h-[340px]">
        {messages.length === 0 ? (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Hi! I&apos;m grounded in your real Finora PostgreSQL paper portfolio and{" "}
              <strong className="text-[#00C9F5]">{pageContext.pageTitle}</strong>{" "}
              context. Ask anything or pick a prompt:
            </p>
            <div className="space-y-1.5">
              {pageContext.suggestedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void askQuestion(q)}
                  className="w-full text-left text-xs rounded-xl px-3 py-2 border transition-colors hover:border-[#00C9F5]"
                  style={{
                    background: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className="max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap"
                style={
                  m.role === "user"
                    ? {
                        background: "linear-gradient(135deg, #0757C8, #087BEE)",
                        color: "#FFFFFF",
                      }
                    : {
                        background: "var(--bg-surface-subtle)",
                        border: "1px solid var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
              >
                {m.content}
              </div>
              {m.meta && (
                <span className="text-[10px] mt-1 px-1" style={{ color: "var(--text-muted)" }}>
                  {m.meta}
                </span>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="text-xs text-[#00C9F5] font-medium px-1">
            Finora AI is analyzing your verified portfolio data...
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t flex items-center gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask about ${pageContext.pageTitle}...`}
          disabled={loading}
          className="finora-input flex-1 text-xs py-2"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="btn-primary py-2 px-3.5 text-xs"
        >
          Send
        </button>
      </form>
    </div>
  );
}
