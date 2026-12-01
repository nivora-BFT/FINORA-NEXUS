import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type {
  MarketWatchItem,
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
} from "@finora/shared";
import {
  fetchMarketWatch,
  fetchPortfolioActivity,
  fetchPortfolioPerformance,
  fetchPortfolioSummary,
  fetchRiskReport,
  formatInrCompact,
} from "../lib/api";
import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";
import { FinancialGoals } from "../components/FinancialGoals";
import { PortfolioChart } from "../components/PortfolioChart";
import { HoldingsTable } from "../components/HoldingsTable";
import { ActivityFeed } from "../components/ActivityFeed";
import { RobotAssistantPanel } from "../components/robot/RobotAssistantPanel";
import { RobotControlBar } from "../components/robot/RobotControlBar";
import { mapStateTo3DClip } from "../components/robot/useRobotStateMachine";
import { useFinancialContext } from "../context/FinancialContextProvider";
import { useRobotCompanion } from "../context/RobotContext";

const ThreeRobotCanvas = lazy(
  () => import("../components/robot/three/ThreeRobotCanvas"),
);

export function Dashboard() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [activities, setActivities] = useState<PortfolioActivity[]>([]);
  const [performance, setPerformance] =
    useState<PortfolioPerformanceResponse | null>(null);
  const [riskReport, setRiskReport] = useState<Awaited<
    ReturnType<typeof fetchRiskReport>
  > | null>(null);
  const [marketItems, setMarketItems] = useState<MarketWatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  const { pageContext } = useFinancialContext();
  const {
    state: robotState,
    isModeB,
    viewportWidth,
    hologramMode,
    turntable,
    activateFullBody,
    returnToPeeking,
    triggerGesture,
  } = useRobotCompanion();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summary, activityList, perf, riskRes, marketRes] =
        await Promise.all([
          fetchPortfolioSummary(),
          fetchPortfolioActivity(),
          fetchPortfolioPerformance(),
          fetchRiskReport().catch(() => null),
          fetchMarketWatch().catch(() => null),
        ]);
      setPortfolio(summary);
      setActivities(activityList);
      setPerformance(perf);
      setRiskReport(riskRes);
      setMarketItems(marketRes?.items.slice(0, 3) ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load portfolio data",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Celebrate genuinely achieved goals when Mode B is active (never fabricated)
  useEffect(() => {
    if (!isModeB || !portfolio) return;
    const hasAchievedGoal = portfolio.goals.some(
      (g) => g.targetAmount > 0 && g.currentAmount >= g.targetAmount,
    );
    if (hasAchievedGoal) {
      triggerGesture("CELEBRATING", 2400);
    }
  }, [isModeB, portfolio, triggerGesture]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in" aria-busy="true">
        <div className="h-20 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 h-72 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
          <div className="lg:col-span-2 h-72 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-2xl mb-2">⚠️</p>
        <h2 className="text-base font-bold">Unable to load portfolio</h2>
        <p className="text-xs mt-1 mb-5" style={{ color: "var(--text-muted)" }}>
          {error || "No portfolio data returned from API."}
        </p>
        <button onClick={() => void loadData()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const pnlPositive = portfolio.totalPnl >= 0;
  const breachesCount = riskReport?.breaches.length ?? 0;
  const showDockedAssistant = isModeB && viewportWidth >= 1280;
  const { clip, mood } = mapStateTo3DClip(robotState);

  const seriesValues =
    performance?.series.slice(-7).map((p) => p.totalValue) ??
    [940000, 962000, 958000, 985000, 1002000, 1024000];

  const sortedByWeight = [...portfolio.holdings].sort(
    (a, b) => b.currentValue - a.currentValue,
  );
  const topHolding = sortedByWeight[0] ?? null;
  const topHoldingPct =
    topHolding && portfolio.totalValue > 0
      ? ((topHolding.currentValue / portfolio.totalValue) * 100).toFixed(1)
      : "0.0";
  const cashPct =
    portfolio.totalValue > 0
      ? ((portfolio.cashAvailable / portfolio.totalValue) * 100).toFixed(1)
      : "0.0";
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start animate-fade-in">
      {/* Main Command Center Column */}
      <div
        className={`${
          showDockedAssistant ? "xl:col-span-8" : "xl:col-span-12"
        } space-y-6 min-w-0`}
      >
        {/* Welcome & Portfolio Health Banner */}
        <div className="glass-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#0757C8] to-[#00C9F5] flex items-center justify-center text-white text-xl shadow-[0_0_24px_rgba(0,201,245,0.3)] flex-shrink-0">
              ⚡
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                  {portfolio.portfolioName}
                </h1>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                  style={{
                    background: "rgba(245, 185, 40, 0.14)",
                    borderColor: "rgba(245, 185, 40, 0.35)",
                    color: "#F5B928",
                  }}
                >
                  {portfolio.isIllustrative ? "Illustrative / Paper" : "Paper"}
                </span>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                  style={{
                    background: "rgba(0, 201, 245, 0.12)",
                    borderColor: "rgba(0, 201, 245, 0.3)",
                    color: "#8DEEFF",
                  }}
                >
                  {todayLabel}
                </span>
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                Persisted in PostgreSQL · Reference prices (not live broker feeds) · AI Agent{" "}
                <span className="text-[#00C9F5] font-semibold">
                  {isModeB ? "Active" : "Standby"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <div
              className="rounded-xl px-3.5 py-2 border text-right"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor:
                  breachesCount === 0
                    ? "rgba(0, 201, 245, 0.3)"
                    : "rgba(245, 185, 40, 0.4)",
              }}
            >
              <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Portfolio Health
              </p>
              <p
                className={`text-xs font-bold ${
                  breachesCount === 0 ? "text-[#00C9F5]" : "text-[#F5B928]"
                }`}
              >
                {breachesCount === 0
                  ? "Optimal · Clear"
                  : `${breachesCount} Guardrail Alert(s)`}
              </p>
            </div>

            {!isModeB && (
              <button
                type="button"
                onClick={activateFullBody}
                className="btn-primary text-xs py-2 px-3.5"
              >
                Wake 3D AI
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-secondary text-xs py-2 px-3.5"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* 4 Summary KPI Cards with Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Portfolio Value"
            value={formatInrCompact(portfolio.totalValue)}
            change={`${pnlPositive ? "▲" : "▼"} ${formatInrCompact(Math.abs(portfolio.totalPnl))} (${portfolio.totalPnlPct.toFixed(1)}%)`}
            changeType={pnlPositive ? "positive" : "negative"}
            icon="💼"
            iconBg="rgba(8, 123, 238, 0.18)"
            iconColor="#00C9F5"
            sparkline={seriesValues}
          />
          <StatCard
            label="Holdings Value"
            value={formatInrCompact(portfolio.holdingsValue)}
            change={`Invested ${formatInrCompact(portfolio.totalInvested)}`}
            changeType="neutral"
            icon="📈"
            iconBg="rgba(0, 201, 245, 0.16)"
            iconColor="#8DEEFF"
            sparkline={[82, 86, 85, 89, 92, 95]}
          />
          <StatCard
            label="Paper Cash"
            value={formatInrCompact(portfolio.cashAvailable)}
            change="Available for paper orders"
            changeType="neutral"
            icon="💵"
            iconBg="rgba(245, 185, 40, 0.16)"
            iconColor="#F5B928"
            sparkline={[50, 48, 49, 47, 46, 46]}
          />
          <StatCard
            label="Risk & Goals"
            value={`${portfolio.goals.length} Goals`}
            change={
              breachesCount === 0
                ? `${portfolio.holdings.length} holdings · Clear`
                : `${breachesCount} guardrail breach(es)`
            }
            changeType={breachesCount === 0 ? "positive" : "negative"}
            icon="🛡️"
            iconBg="rgba(7, 87, 200, 0.22)"
            iconColor="#FFD86B"
            sparkline={[40, 45, 48, 52, 58, 62]}
          />
        </div>

        {/* Performance & Asset Allocation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 min-w-0">
            <PortfolioChart performance={performance} />
          </div>
          <div className="lg:col-span-5 min-w-0">
            <AssetAllocation
              allocation={portfolio.allocation}
              isIllustrative={portfolio.isIllustrative}
            />
          </div>
        </div>

        {/* Goals & Market Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 min-w-0">
            <FinancialGoals goals={portfolio.goals} />
          </div>

          <div className="lg:col-span-5 glass-card p-6 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold">Market Overview</h3>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Tracked reference instruments &amp; freshness
                </p>
              </div>
              <Link
                to="/market-watch"
                className="text-xs font-semibold text-[#00C9F5] hover:underline"
              >
                View All →
              </Link>
            </div>

            {marketItems.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
                No tracked market instruments loaded.
              </p>
            ) : (
              <div className="space-y-3">
                {marketItems.map((item) => (
                  <div
                    key={item.instrumentId}
                    className="rounded-xl p-3 border flex items-center justify-between gap-3"
                    style={{
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.symbol}</p>
                      <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                        {item.name} · {item.providerCode ?? item.exchange}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs font-extrabold">
                        {item.ltp !== null
                          ? `₹${item.ltp.toLocaleString("en-IN")}`
                          : "—"}
                      </p>
                      <span
                        className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full"
                        style={{
                          background: "rgba(0, 201, 245, 0.14)",
                          color: "#00C9F5",
                        }}
                      >
                        {item.freshness}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Holdings & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 min-w-0">
            <HoldingsTable holdings={portfolio.holdings} />
          </div>
          <div className="lg:col-span-5 space-y-6 min-w-0">
            {/* Finora Wealth Intelligence Insights (Deterministic vs AI clearly labelled) */}
            <div className="glass-card p-6 animate-fade-in">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold">AI Wealth Insights</h3>
                  <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Verified deterministic metrics + Finora AI companion
                  </p>
                </div>
                <span
                  className="text-[9px] font-semibold px-2 py-0.5 rounded-full border"
                  style={{
                    background: "rgba(0, 201, 245, 0.12)",
                    borderColor: "rgba(0, 201, 245, 0.3)",
                    color: "#00C9F5",
                  }}
                >
                  Verified Data
                </span>
              </div>
              <ul className="space-y-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                {topHolding && (
                  <li className="flex items-start gap-2">
                    <span className="text-[#00C9F5] font-bold">•</span>
                    <span>
                      Top position: <strong>{topHolding.name}</strong> at{" "}
                      <strong>{topHoldingPct}%</strong> of total portfolio (
                      {formatInrCompact(topHolding.currentValue)}).
                    </span>
                  </li>
                )}
                <li className="flex items-start gap-2">
                  <span className="text-[#F5B928] font-bold">•</span>
                  <span>
                    Uninvested paper cash: <strong>{formatInrCompact(portfolio.cashAvailable)}</strong>{" "}
                    ({cashPct}% liquidity buffer).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#00C9F5] font-bold">•</span>
                  <span>
                    Guardrail status:{" "}
                    <strong>
                      {breachesCount === 0
                        ? "All deterministic concentration limits clear"
                        : `${breachesCount} guardrail alert(s) require review`}
                    </strong>
                    .
                  </span>
                </li>
              </ul>
              {!isModeB && (
                <button
                  type="button"
                  onClick={() => {
                    activateFullBody();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="btn-secondary text-xs w-full mt-4 py-2"
                >
                  Ask Finora AI to Explain Portfolio
                </button>
              )}
            </div>

            <ActivityFeed activities={activities} />
          </div>
        </div>

        {/* Footer disclaimer */}
        <div className="text-center py-4 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            ⚠️ Portfolio data is persisted in local PostgreSQL as an Illustrative / Paper
            portfolio. Reference prices are not live broker feeds.
          </p>
        </div>
      </div>

      {/* Right-Hand AI Assistant & Full-Body 3D Robot Stage (Desktop Mode B) */}
      {showDockedAssistant && (
        <aside
          className="xl:col-span-4 space-y-4 sticky top-20"
          data-robot-mode="active-3d"
          data-robot-state={robotState}
        >
          <RobotAssistantPanel
            pageContext={pageContext}
            className="!w-full"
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

          {/* Full-Body 3D Robot Stage on Glowing Holographic Pad */}
          <div
            className="glass-card p-3 flex flex-col items-center overflow-hidden"
            style={{
              background:
                "radial-gradient(circle at 50% 65%, rgba(0, 201, 245, 0.16), rgba(6, 17, 47, 0.88))",
            }}
          >
            <div className="w-full flex items-center justify-between gap-2 px-1 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#00C9F5]">
                3D AI Companion · {robotState}
              </span>
              {hologramMode && (
                <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9F5]/20 text-[#8DEEFF] border border-[#00C9F5]/40">
                  Hologram
                </span>
              )}
            </div>

            <div className="w-full h-80">
              {webglFallback ? (
                <div className="w-full h-full flex flex-col items-center justify-center">
                  <img
                    src="/assets/robot/front.png"
                    alt="Finora AI Robot (2D Fallback)"
                    className="h-48 w-auto object-contain finora-robot-bob"
                  />
                  <span className="text-[10px] text-[#8DEEFF] mt-1">
                    WebGL unavailable — 2D fallback active
                  </span>
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#8DEEFF]">
                      Initializing 3D Finora Robot...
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

            <div className="w-full pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <RobotControlBar />
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
