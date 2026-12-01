import { useState, type FormEvent } from "react";
import type { FinancialPageContext } from "../../context/FinancialContextProvider";
import { sendAiChat } from "../../lib/api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta?: string;
}

interface RobotAssistantPanelProps {
  pageContext: FinancialPageContext;
  onStateChange?: (
    next: "listening" | "thinking" | "pointing" | "speaking" | "offline" | "idle",
  ) => void;
  onClose: () => void;
  onHideRobot: () => void;
  className?: string;
}

export function RobotAssistantPanel({
  pageContext,
  onStateChange,
  onClose,
  onHideRobot,
  className = "",
}: RobotAssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();

  async function askQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: trimmed },
    ]);
    setInput("");
    setLoading(true);
    onStateChange?.("listening");
    const thinkTimer = window.setTimeout(() => {
      onStateChange?.("thinking");
    }, 380);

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
      window.clearTimeout(thinkTimer);
      if (res.conversationId) {
        setConversationId(res.conversationId);
      }
      if (!res.connected) {
        onStateChange?.("offline");
      } else if (/\b(chart|allocation|performance|risk|portfolio)\b/i.test(trimmed)) {
        onStateChange?.("pointing");
      } else {
        onStateChange?.("speaking");
      }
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
      window.clearTimeout(thinkTimer);
      onStateChange?.("offline");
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
      className={`w-[calc(100vw-2rem)] sm:w-[370px] flex flex-col rounded-2xl border overflow-hidden shadow-2xl finora-robot-enter ${className}`}
      style={{
        background: "var(--bg-surface-solid)",
        borderColor: "rgba(0, 201, 245, 0.36)",
        boxShadow: "0 20px 56px rgba(6, 17, 47, 0.52)",
      }}
      role="dialog"
      aria-label="Finora AI Assistant"
    >
      {/* Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 border-b"
        style={{
          background:
            "linear-gradient(135deg, #06112F 0%, #071B49 60%, #0757C8 100%)",
          borderColor: "rgba(0, 201, 245, 0.28)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-[#06112F]/80 border border-[#00C9F5]/35 p-0.5 flex items-center justify-center flex-shrink-0">
            <img
              src={
                loading
                  ? "/assets/robot/finora-v2/expressions/thinking.png"
                  : "/assets/robot/finora-v2/expressions/happy.png"
              }
              alt="Finora AI"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              Finora AI Assistant
            </p>
            <p className="text-[10px] text-[#8DEEFF] truncate">
              Grounded in {pageContext.pageTitle}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={onHideRobot}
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

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 min-h-[200px] max-h-[300px]">
        {messages.length === 0 ? (
          <div className="space-y-2">
            <div
              className="rounded-xl p-3 text-xs leading-relaxed border"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Hello! I&apos;m your Finora AI assistant. How can I help you today?
            </div>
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
                <span
                  className="text-[10px] mt-1 px-1"
                  style={{ color: "var(--text-muted)" }}
                >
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
          placeholder="Ask me anything..."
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
