import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type {
  MarketWatchItem,
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
} from "@finora/shared";
import {
  ApiRequestError,
  type ApiErrorKind,
  fetchAgentMandate,
  fetchAgentProposals,
  fetchMarketWatch,
  fetchPortfolioActivity,
  fetchPortfolioPerformance,
  fetchPortfolioSummary,
  fetchRiskReport,
  formatInrCompact,
} from "../lib/api";
import { ApiErrorState } from "../components/ApiErrorState";
import {
  AgentWorkflowPipeline,
  type AgentWorkflowState,
} from "../components/AgentWorkflowPipeline";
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
  const [agentMandateStatus, setAgentMandateStatus] = useState<string>("paused");
  const [agentProposals, setAgentProposals] = useState<
    Awaited<ReturnType<typeof fetchAgentProposals>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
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
    setErrorKind(null);
    try {
      const [
        summary,
        activityList,
        perf,
        riskRes,
        marketRes,
        mandateRes,
        proposalsRes,
      ] = await Promise.all([
        fetchPortfolioSummary(),
        fetchPortfolioActivity(),
        fetchPortfolioPerformance(),
        fetchRiskReport().catch(() => null),
        fetchMarketWatch().catch(() => null),
        fetchAgentMandate().catch(() => null),
        fetchAgentProposals().catch(() => []),
      ]);
      setPortfolio(summary);
      setActivities(activityList);
      setPerformance(perf);
      setRiskReport(riskRes);
      setMarketItems(marketRes?.items.slice(0, 4) ?? []);
      setAgentMandateStatus(
        mandateRes ? (mandateRes.isPaused ? "paused" : "active") : "paused",
      );
      setAgentProposals(proposalsRes);
    } catch (err) {
      setErrorKind(err instanceof ApiRequestError ? err.kind : "http");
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
        <div className="h-44 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-2xl bg-[#0B1F52]/50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <ApiErrorState
        title="Unable to load portfolio"
        error={error}
        errorKind={errorKind}
        onRetry={() => void loadData()}
      />
    );
  }

  const pnlPositive = portfolio.totalPnl >= 0;
  const breachesCount = riskReport?.breaches.length ?? 0;
  const isDesktop = viewportWidth >= 1280;
  const showDockedAssistant = isModeB && isDesktop;
  const { clip, mood } = mapStateTo3DClip(robotState);

  const freshCount = marketItems.filter((m) => {
    const f = String(m.freshness).toUpperCase();
    return f === "FRESH" || f === "LIVE";
  }).length;
  const latestActivity = activities[0] ?? null;

  const companionStageCard = (
    <div
      className="nexus-stage p-4 sm:p-5 flex flex-col items-center overflow-hidden"
      data-robot-mode={isModeB ? "active-3d" : "stage-ready"}
      data-robot-state={robotState}
    >
      <div className="w-full flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-[#00C9F5] animate-pulse flex-shrink-0" />
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8DEEFF] truncate">
            Finora AI Companion · {robotState === "PEEKING" ? "IDLE" : robotState}
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {hologramMode && (
            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9F5]/20 text-[#8DEEFF] border border-[#00C9F5]/40">
              Holo
            </span>
          )}
          <button
            type="button"
            onClick={() => (isModeB ? returnToPeeking("repeek") : activateFullBody())}
            className="rounded-full px-2.5 py-1 text-[10px] font-semibold border transition-colors bg-[#087BEE]/20 text-[#8DEEFF] border-[#00C9F5]/35 hover:bg-[#087BEE] hover:text-white"
          >
            {isModeB ? "Close Chat" : "Open AI Chat"}
          </button>
        </div>
      </div>

      <div className="w-full h-64 sm:h-72 xl:h-80">
        {webglFallback ? (
          <div className="w-full h-full flex flex-col items-center justify-center">
            <img
              src="/assets/robot/finora-v2/turnaround/front.png"
              alt="Finora AI Robot"
              className="h-48 w-auto object-contain finora-robot-bob"
            />
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-xs text-[#8DEEFF]">
                Initializing Finora Stage...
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

      <div
        className="w-full pt-3 mt-1 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <RobotControlBar />
      </div>
    </div>
  );

  const seriesValues =
    (performance?.series.length ?? 0) >= 2 && performance
      ? performance.series.slice(-10).map((p) => p.totalValue)
      : [940000, 962000, 958000, 985000, 1002000, 1024000];
  const sparkPoints = seriesValues
    .map((v, i) => {
      const min = Math.min(...seriesValues);
      const max = Math.max(...seriesValues);
      const x = (i / Math.max(1, seriesValues.length - 1)) * 140;
      const y = max === min ? 18 : 34 - ((v - min) / (max - min)) * 28;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const valuedHoldings = portfolio.holdings.filter((h) => h.currentValue !== null);
  const sortedByWeight = [...valuedHoldings].sort(
    (a, b) => (b.currentValue ?? 0) - (a.currentValue ?? 0),
  );
  const topHolding = sortedByWeight[0] ?? null;
  const topHoldingPct =
    topHolding && topHolding.currentValue !== null && portfolio.totalValue > 0
      ? ((topHolding.currentValue / portfolio.totalValue) * 100).toFixed(1)
      : "0.0";
  const cashPct =
    portfolio.totalValue > 0
      ? ((portfolio.cashAvailable / portfolio.totalValue) * 100).toFixed(1)
      : "0.0";

  const avgGoalPct =
    portfolio.goals.length > 0
      ? Math.round(
          portfolio.goals.reduce((s, g) => s + g.progressPct, 0) /
            portfolio.goals.length,
        )
      : 0;

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Strict PostgreSQL-confirmed Agent Workflow State
  const hasApproved = agentProposals.some(
    (p) => p.status === "approved" || p.status === "executed",
  );
  const hasExecuted =
    agentProposals.some((p) => p.status === "executed") ||
    activities.some((a) => a.activityType === "PAPER_ORDER_FILLED");

  const workflowState: AgentWorkflowState = {
    observed: Boolean(portfolio),
    analyzed: Boolean(riskReport),
    planned: agentMandateStatus === "active",
    validated: riskReport !== null,
    proposed: agentProposals.length > 0,
    approved: hasApproved,
    executed: hasExecuted,
    reconciled: hasExecuted && Boolean(portfolio),
    mandateStatus: agentMandateStatus,
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start animate-fade-in">
      {/* Main Nexus Wealth Command Center */}
      <div className="xl:col-span-8 space-y-6 min-w-0">
        {/* A. WEALTH OVERVIEW HERO (Prominent Institutional Terminal Hero) */}
        <section className="nexus-hero p-6 sm:p-7 overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Primary Portfolio Value Focal Block */}
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#00C9F5]">
                  FINORA NEXUS · WEALTH TERMINAL
                </span>
                <span
                  className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border"
                  style={{
                    background: "rgba(245, 185, 40, 0.12)",
                    borderColor: "rgba(245, 185, 40, 0.32)",
                    color: "#F5B928",
                  }}
                >
                  {portfolio.isIllustrative ? "Illustrative / Paper" : "Paper Mode"}
                </span>
                <span
                  className="text-[10px] font-medium px-2.5 py-0.5 rounded-full border"
                  style={{
                    background: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  {todayLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-4 pt-1">
                <h1 className="text-4xl sm:text-[44px] font-extrabold tracking-tight leading-none tabular-nums">
                  {formatInrCompact(portfolio.totalValue)}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold tabular-nums border ${
                    pnlPositive
                      ? "bg-[#00C9F5]/10 border-[#00C9F5]/30 text-[#8DEEFF]"
                      : "bg-rose-500/12 border-rose-400/35 text-rose-300"
                  }`}
                >
                  {pnlPositive ? "▲" : "▼"}{" "}
                  {formatInrCompact(Math.abs(portfolio.totalPnl))} (
                  {portfolio.totalPnlPct.toFixed(1)}%)
                </span>
              </div>

              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {portfolio.portfolioName} · Persisted in PostgreSQL · Reference prices (not live broker feeds)
              </p>
            </div>

            {/* Hero Sparkline + Aligned Actions */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 flex-shrink-0">
              <div
                className="rounded-xl px-3 py-1.5 border"
                style={{
                  background: "rgba(6, 17, 47, 0.45)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <svg
                  width="140"
                  height="38"
                  viewBox="0 0 140 38"
                  className="opacity-95"
                  aria-hidden="true"
                >
                  <polyline
                    fill="none"
                    stroke="#00C9F5"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkPoints}
                  />
                </svg>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isModeB && (
                  <button
                    type="button"
                    onClick={activateFullBody}
                    className="btn-primary text-xs py-2 px-4"
                  >
                    Ask AI Companion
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
          </div>

          {/* Institutional Telemetry Metric Strip */}
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Invested Capital
              </p>
              <p className="text-base sm:text-lg font-bold mt-0.5 tabular-nums">
                {formatInrCompact(portfolio.totalInvested)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Holdings Value
              </p>
              <p className="text-base sm:text-lg font-bold mt-0.5 tabular-nums">
                {formatInrCompact(portfolio.holdingsValue)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Paper Cash
              </p>
              <p className="text-base sm:text-lg font-bold mt-0.5 text-[#FFD86B] tabular-nums">
                {formatInrCompact(portfolio.cashAvailable)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Health &amp; Agent
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    breachesCount === 0
                      ? "bg-[#00C9F5]/10 border-[#00C9F5]/30 text-[#8DEEFF]"
                      : "bg-amber-500/12 border-amber-400/35 text-amber-300"
                  }`}
                >
                  {breachesCount === 0 ? "Optimal" : `${breachesCount} Alert`}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border border-[#087BEE]/35 bg-[#087BEE]/15 text-[#8DEEFF] capitalize">
                  {agentMandateStatus}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Dedicated AI Companion Stage for Tablet & Mobile (< 1280px) */}
        {!isDesktop && companionStageCard}

        {/* B & C. Performance Visualization & Asset Allocation Intelligence */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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

        {/* F. Autonomous Agent Activity Pipeline */}
        <AgentWorkflowPipeline state={workflowState} />

        {/* D. AI Intelligence Panel + Market Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 glass-card p-6 animate-fade-in min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold">Finora Intelligence</h3>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Calculated portfolio facts separated from AI interpretation
                </p>
              </div>
              {!isModeB && (
                <button
                  type="button"
                  onClick={() => {
                    activateFullBody();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  Ask Finora AI
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {topHolding && (
                <div
                  className="rounded-xl p-3.5 border transition-colors hover:border-[#00C9F5]/35"
                  style={{
                    background: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#00C9F5]">
                    Verified Data · Health &amp; Weight
                  </span>
                  <p className="text-xs font-semibold mt-1">
                    {topHolding.name} ({topHoldingPct}%)
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    Top position valued at{" "}
                    {topHolding.currentValue !== null
                      ? formatInrCompact(topHolding.currentValue)
                      : "Unavailable"}
                    .
                  </p>
                </div>
              )}

              <div
                className="rounded-xl p-3.5 border transition-colors hover:border-[#F5B928]/35"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#F5B928]">
                  Calculated Analysis · Risk
                </span>
                <p className="text-xs font-semibold mt-1">
                  {breachesCount === 0
                    ? "Guardrails Clear"
                    : `${breachesCount} Guardrail Alert(s)`}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Cash liquidity buffer at {cashPct}% ({formatInrCompact(portfolio.cashAvailable)}).
                </p>
              </div>

              <div
                className="rounded-xl p-3.5 border transition-colors hover:border-[#8DEEFF]/35"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#8DEEFF]">
                  Calculated Analysis · Goals
                </span>
                <p className="text-xs font-semibold mt-1">
                  {portfolio.goals.length} Active Goals ({avgGoalPct}% avg)
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Tracked toward target corpus milestones in INR.
                </p>
              </div>

              <div
                className="rounded-xl p-3.5 border transition-colors hover:border-[#00C9F5]/35"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#00C9F5]">
                  Verified Data · Feed Freshness
                </span>
                <p className="text-xs font-semibold mt-1">
                  {marketItems.length > 0
                    ? `${freshCount}/${marketItems.length} Reference Feeds Fresh`
                    : "Reference Feeds Idle"}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Local reference pricing; no live broker execution.
                </p>
              </div>

              <div
                className="rounded-xl p-3.5 border transition-colors hover:border-[#F5B928]/35"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#F5B928]">
                  Verified Data · Agent Activity
                </span>
                <p className="text-xs font-semibold mt-1 capitalize">
                  Mandate {agentMandateStatus} · {agentProposals.length} Proposal(s)
                </p>
                <p className="text-[11px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
                  {latestActivity ? latestActivity.title : "No recent autonomous ledger events."}
                </p>
              </div>

              <div
                className="rounded-xl p-3.5 border transition-colors hover:border-[#00C9F5]/35"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#00C9F5]">
                  AI Interpretation · Local Ollama
                </span>
                <p className="text-xs font-semibold mt-1">
                  {isModeB ? `Companion ${robotState}` : "Grounded Explanation Ready"}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Explains holdings &amp; risk from PostgreSQL without inventing data.
                </p>
              </div>
            </div>
          </div>

          {/* Market Overview */}
          <div className="lg:col-span-5 glass-card p-6 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold">Market Intelligence</h3>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Tracked reference instruments &amp; feed freshness
                </p>
              </div>
              <Link
                to="/market-watch"
                className="text-xs font-semibold text-[#00C9F5] hover:underline"
              >
                Market Watch →
              </Link>
            </div>

            {marketItems.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
                No tracked market instruments loaded.
              </p>
            ) : (
              <div className="space-y-2.5">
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

        {/* E. Holdings Table, Goals & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 min-w-0">
            <HoldingsTable holdings={portfolio.holdings} />
          </div>
          <div className="lg:col-span-5 space-y-6 min-w-0">
            <FinancialGoals goals={portfolio.goals} />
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

      {/* Dedicated AI Companion Stage + Integrated Assistant (Desktop >= 1280px) */}
      {isDesktop && (
        <aside className="xl:col-span-4 space-y-4 sticky top-20">
          {companionStageCard}

          {showDockedAssistant && (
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
          )}
        </aside>
      )}
    </div>
  );
}
