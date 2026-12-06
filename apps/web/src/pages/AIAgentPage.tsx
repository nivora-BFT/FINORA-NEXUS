import { useCallback, useEffect, useState } from "react";
import type {
  AiConversationItem,
  AiDataSources,
  AiStatusResponse,
} from "@finora/shared";
import {
  deleteAiConversation,
  fetchAiConversations,
  fetchAiStatus,
  sendAiChat,
} from "../lib/api";

const QUICK_PROMPTS = [
  "Summarize my portfolio allocation and cash position.",
  "Explain my financial goals progress and projected shortfall.",
  "What risk metrics are available vs unavailable right now?",
  "Explain volatility, drawdown, and diversification in plain language.",
  "Explain my data provenance and any restricted or unavailable feeds.",
];

export function AIAgentPage() {
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [conversations, setConversations] = useState<AiConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    {
      role: "user" | "assistant";
      content: string;
      sources?: AiDataSources | null;
      model?: string | null;
      connected?: boolean;
    }[]
  >([]);
  const [input, setInput] = useState("");
  const [persistHistory, setPersistHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [st, convs] = await Promise.all([
        fetchAiStatus(),
        fetchAiConversations(),
      ]);
      setStatus(st);
      setConversations(convs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setSending(true);
    if (!promptText) setInput("");

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    try {
      const res = await sendAiChat({
        conversationId: activeConvId ?? undefined,
        message: text,
        persistHistory,
      });
      if (res.conversationId) {
        setActiveConvId(res.conversationId);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          sources: res.sources,
          model: `${res.provider}/${res.model}`,
          connected: res.connected,
        },
      ]);
      if (persistHistory) {
        setConversations(await fetchAiConversations());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI request failed");
    } finally {
      setSending(false);
    }
  };

  const handleSelectConv = (conv: AiConversationItem) => {
    setActiveConvId(conv.id);
    setMessages(
      conv.messages.map((m) => ({
        role: m.role,
        content: m.content,
        sources: m.dataSources,
        model: m.model,
      })),
    );
  };

  const handleDeleteConv = async (id: string) => {
    setError(null);
    try {
      await deleteAiConversation(id);
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
      setConversations(await fetchAiConversations());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete conversation");
    }
  };

  if (loading) {
    return (
      <div
        className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  const connected = Boolean(status?.connected);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Status Banner */}
      <div className="glass-card-dark p-6 relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-gradient-to-br from-[#0757C8]/30 to-[#00C9F5]/20 blur-3xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0757C8] to-[#00C9F5] flex items-center justify-center text-xl shadow-sm">
              🤖
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white">
                Local AI Wealth Agent
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    connected ? "bg-emerald-400" : "bg-[#F5B928]"
                  }`}
                />
                <span className="text-xs font-semibold text-[#D4E4FF]">
                  {connected
                    ? `Connected · ${status?.provider} (${status?.model})`
                    : `Disconnected · ${status?.reason || "Ollama unavailable"}`}
                </span>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#D4E4FF] cursor-pointer">
            <input
              type="checkbox"
              checked={persistHistory}
              onChange={(e) => setPersistHistory(e.target.checked)}
              className="rounded accent-[#00C9F5]"
            />
            Save conversation history
          </label>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Saved Conversations */}
        <div className="lg:col-span-1 min-w-0 glass-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2
              className="text-xs font-bold uppercase tracking-wide"
              style={{ color: "var(--text-primary)" }}
            >
              History
            </h2>
            <button
              type="button"
              onClick={() => {
                setActiveConvId(null);
                setMessages([]);
              }}
              className="text-[11px] font-semibold text-[#00C9F5] hover:text-[#8DEEFF] hover:underline"
            >
              + New Chat
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="text-[11px] py-4 text-center" style={{ color: "var(--text-muted)" }}>
              No saved conversations.
            </p>
          ) : (
            <div className="space-y-1.5">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs border transition-colors ${
                    activeConvId === c.id
                      ? "bg-[#00C9F5]/14 border-[#00C9F5]/35 text-[#8DEEFF] font-semibold"
                      : "border-transparent hover:bg-white/[0.04]"
                  }`}
                  style={
                    activeConvId === c.id
                      ? undefined
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSelectConv(c)}
                    className="truncate text-left flex-1"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConv(c.id)}
                    className="text-[10px] hover:text-rose-400 flex-shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Delete conversation"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-3 min-w-0 glass-card p-6 flex flex-col space-y-4 min-h-[420px]">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void handleSend(q)}
                className="text-[11px] rounded-full border px-3 py-1 transition-colors hover:border-[#00C9F5]/50 disabled:opacity-50"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto max-h-[420px] pr-1">
            {messages.length === 0 ? (
              <p className="text-xs py-12 text-center" style={{ color: "var(--text-muted)" }}>
                Ask about your portfolio, goals, risk concentration, or data freshness.
                Responses are grounded in PostgreSQL records and never fabricate prices.
              </p>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-2xl p-4 text-xs leading-relaxed border ${
                    m.role === "user"
                      ? "bg-[#087BEE] border-[#00C9F5]/40 text-white ml-6 sm:ml-8"
                      : "mr-2 sm:mr-4"
                  }`}
                  style={
                    m.role === "user"
                      ? undefined
                      : {
                          background: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                >
                  {m.role === "assistant" && (
                    <div className="mb-1.5 flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                          m.connected === false
                            ? "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35"
                            : "bg-purple-500/14 text-purple-200 border-purple-400/35"
                        }`}
                      >
                        {m.connected === false ? "Deterministic Fallback" : "AI-Generated"}
                      </span>
                      {m.model && (
                        <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                          {m.model}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.sources && (
                    <div
                      className="mt-3 pt-2 border-t text-[10px] space-y-0.5"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <p>
                        <strong className="text-[#8DEEFF]">Source:</strong> {m.sources.portfolioBasis} ·{" "}
                        <strong className="text-[#8DEEFF]">Freshness:</strong> {m.sources.freshnessSummary}
                      </p>
                      {m.sources.unavailableMetrics.length > 0 && (
                        <p>
                          <strong className="text-[#FFD86B]">Unavailable:</strong>{" "}
                          {m.sources.unavailableMetrics.join("; ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex gap-2 pt-3 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Finora AI about your paper portfolio..."
              className="flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 text-xs outline-none focus:border-[#00C9F5]"
              style={{
                background: "var(--bg-input)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="btn-primary text-xs px-5 disabled:opacity-50 flex-shrink-0"
            >
              {sending ? "Thinking..." : "Send"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
