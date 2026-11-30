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
    return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Activity</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Portfolio Activity & Audit Log
          </h2>
          <p className="text-[11px] text-gray-500">
            All persisted portfolio events (`portfolio_activity`)
          </p>
        </div>
        <span className="text-[11px] text-gray-500">{activities.length} events</span>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No portfolio activity recorded yet.
        </p>
      ) : (
        <div className="space-y-2">
          {activities.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-gray-200/80 bg-white/60 p-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 text-finora-blue font-semibold">
                    {item.activityType}
                  </span>
                  <p className="text-xs font-bold text-gray-900">{item.title}</p>
                </div>
                <p className="text-[11px] text-gray-600 mt-1">{item.description}</p>
              </div>
              <span className="text-[10px] text-gray-400 flex-shrink-0">
                {new Date(item.createdAt).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
