import { useCallback, useEffect, useState } from "react";
import type { PortfolioActivity } from "@finora/shared";
import { fetchPortfolioActivity } from "../lib/api";

export function ActivityPage() {
  const [activities, setActivities] = useState<PortfolioActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setActivities(await fetchPortfolioActivity());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load activity");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div
        className="h-64 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Activity
        </p>
        <p className="text-xs mt-1 mb-4" style={{ color: "var(--text-muted)" }}>
          {error}
        </p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Portfolio Activity &amp; Audit Log
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            All persisted portfolio events (`portfolio_activity`)
          </p>
        </div>
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border tabular-nums"
          style={{
            background: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {activities.length} events
        </span>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
          No portfolio activity recorded yet.
        </p>
      ) : (
        <div className="space-y-2.5">
          {activities.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3.5 transition-colors hover:border-[#00C9F5]/35"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-[#00C9F5]/30 bg-[#00C9F5]/12 text-[#8DEEFF] font-semibold">
                    {item.activityType}
                  </span>
                  <p className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    {item.title}
                  </p>
                </div>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                  {item.description}
                </p>
              </div>
              <span
                className="text-[10px] tabular-nums flex-shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {new Date(item.createdAt).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
