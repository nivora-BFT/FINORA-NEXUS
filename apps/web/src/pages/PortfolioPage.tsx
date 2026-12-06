import { useCallback, useEffect, useState } from "react";
import type {
  AmfiSchemeItem,
  MarketDataOverview,
  PortfolioSummary,
} from "@finora/shared";
import {
  ApiRequestError,
  type ApiErrorKind,
  addPersonalAmfiInstrument,
  fetchInstrumentHistory,
  fetchMarketDataPolicyStatus,
  fetchMarketDataStatus,
  fetchPortfolioSummary,
  formatInrCompact,
  formatInrExact,
  searchAmfiSchemes,
  triggerAmfiIngestion,
} from "../lib/api";
import { ApiErrorState } from "../components/ApiErrorState";
import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";

const FRESHNESS_BADGE: Record<
  string,
  { label: string; cls: string }
> = {
  LIVE: {
    label: "LIVE",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
  },
  FRESH: {
    label: "Fresh",
    cls: "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35",
  },
  DELAYED: {
    label: "Delayed",
    cls: "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35",
  },
  STALE: {
    label: "Stale",
    cls: "bg-rose-500/15 text-rose-300 border-rose-400/35",
  },
  UNAVAILABLE: {
    label: "Unavailable",
    cls: "bg-[#071B49]/70 text-[#8FA6CF] border-[#8FA6CF]/25",
  },
  MARKET_CLOSED: {
    label: "Market Closed",
    cls: "bg-[#087BEE]/15 text-[#8DEEFF] border-[#087BEE]/35",
  },
  NAV_PENDING: {
    label: "NAV Pending",
    cls: "bg-[#087BEE]/15 text-[#D4E4FF] border-[#8DEEFF]/30",
  },
  fresh: {
    label: "Fresh",
    cls: "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35",
  },
  delayed: {
    label: "Delayed",
    cls: "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35",
  },
  stale: {
    label: "Stale",
    cls: "bg-rose-500/15 text-rose-300 border-rose-400/35",
  },
  unavailable: {
    label: "Unavailable",
    cls: "bg-[#071B49]/70 text-[#8FA6CF] border-[#8FA6CF]/25",
  },
  market_closed: {
    label: "Market Closed",
    cls: "bg-[#087BEE]/15 text-[#8DEEFF] border-[#087BEE]/35",
  },
  nav_pending: {
    label: "NAV Pending",
    cls: "bg-[#087BEE]/15 text-[#D4E4FF] border-[#8DEEFF]/30",
  },
};

export function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [marketData, setMarketData] = useState<MarketDataOverview | null>(null);
  const [marketDataRestricted, setMarketDataRestricted] = useState(false);
  const [marketDataError, setMarketDataError] = useState<string | null>(null);
  const [amfiAuthorized, setAmfiAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [amfiQuery, setAmfiQuery] = useState("");
  const [amfiResults, setAmfiResults] = useState<AmfiSchemeItem[]>([]);
  const [searchingAmfi, setSearchingAmfi] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<{
    symbol: string;
    rows: { id: string; priceDate: string; price: number; priceType: string; providerCode: string }[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorKind(null);
    setMarketDataRestricted(false);
    setMarketDataError(null);
    try {
      const [sumRes, policyRes] = await Promise.allSettled([
        fetchPortfolioSummary(),
        fetchMarketDataPolicyStatus(),
      ]);

      if (sumRes.status === "rejected") {
        throw sumRes.reason;
      }
      setPortfolio(sumRes.value);

      const policy = policyRes.status === "fulfilled" ? policyRes.value : null;
      const amfiPolicy = policy?.providers.find((p) => p.code === "AMFI");
      const isPublic = policy?.deploymentMode === "public";
      const canUseAmfi =
        !isPublic &&
        Boolean(amfiPolicy?.entitlements.personal_local_display?.permitted) &&
        Boolean(amfiPolicy?.entitlements.storage_historical_retention?.permitted);
      setAmfiAuthorized(canUseAmfi);

      if (isPublic) {
        setMarketData(null);
        setMarketDataRestricted(true);
      } else {
        try {
          const md = await fetchMarketDataStatus();
          setMarketData(md);
        } catch (err) {
          setMarketData(null);
          if (err instanceof ApiRequestError && err.status === 403) {
            setMarketDataRestricted(true);
          } else {
            setMarketDataError(
              err instanceof Error ? err.message : "Failed to load market-data status",
            );
          }
        }
      }
    } catch (err) {
      setErrorKind(err instanceof ApiRequestError ? err.kind : "http");
      setError(err instanceof Error ? err.message : "Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAmfiSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await triggerAmfiIngestion();
      setSyncMessage(
        `AMFI sync (${res.status}): ${res.totalRows} rows parsed, ${res.matchedCount} matched, ${res.insertedCount} inserted, ${res.unmatchedCount} unmatched.`,
      );
      await load();
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "AMFI sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleAmfiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amfiQuery.trim()) return;
    setSearchingAmfi(true);
    try {
      setAmfiResults(await searchAmfiSchemes(amfiQuery.trim()));
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "Scheme search failed");
    } finally {
      setSearchingAmfi(false);
    }
  };

  const handleAddScheme = async (schemeCode: string) => {
    try {
      const added = await addPersonalAmfiInstrument(schemeCode);
      setSyncMessage(
        `Added ${added.symbol} (${added.name}) with AMFI NAV ₹${added.lastNav} (${added.lastNavDate}).`,
      );
      await load();
      const hist = await fetchInstrumentHistory(added.id);
      setSelectedHistory({ symbol: added.symbol, rows: hist });
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "Failed to add AMFI scheme");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-[#00C9F5]/15 bg-[#0B1F52]/55"
            />
          ))}
        </div>
        <div className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60" />
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <ApiErrorState
        title="Unable to load Portfolio"
        error={error}
        errorKind={errorKind}
        onRetry={() => void load()}
      />
    );
  }

  const pnlPos = portfolio.totalPnl >= 0;
  const statusByInstId = new Map(
    (marketData?.instruments ?? []).map((i) => [i.instrumentId, i]),
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Portfolio"
          value={formatInrCompact(portfolio.totalValue)}
          change={`${portfolio.isIllustrative ? "Illustrative / Paper" : "Paper"}`}
          icon="💼"
          iconBg="rgba(0, 201, 245, 0.14)"
          iconColor="#00C9F5"
        />
        <StatCard
          label="Holdings Value"
          value={formatInrCompact(portfolio.holdingsValue)}
          change={`Invested ${formatInrCompact(portfolio.totalInvested)}`}
          icon="📈"
          iconBg="rgba(16, 185, 129, 0.14)"
          iconColor="#34d399"
        />
        <StatCard
          label="Paper Cash"
          value={formatInrExact(portfolio.cashAvailable)}
          change="INR available"
          icon="💵"
          iconBg="rgba(8, 123, 238, 0.16)"
          iconColor="#8DEEFF"
        />
        <StatCard
          label="Unrealized P&L"
          value={formatInrCompact(portfolio.totalPnl)}
          change={`${pnlPos ? "+" : ""}${portfolio.totalPnlPct.toFixed(2)}% (Ref prices)`}
          changeType={pnlPos ? "positive" : "negative"}
          icon="⚡"
          iconBg="rgba(245, 185, 40, 0.14)"
          iconColor="#F5B928"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
        <div className="xl:col-span-3 min-w-0 glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="min-w-0">
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Holdings Detail
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Reference valuations are kept separate from verified market data feeds.
              </p>
            </div>
          </div>

          {portfolio.holdings.length === 0 ? (
            <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
              No holdings in this portfolio yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className="border-b text-left text-[10px] uppercase tracking-wider"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="py-2 pr-3">Instrument</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Ref Price</th>
                    <th className="py-2 pr-3">Market Feed</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2">Unrealized P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.holdings.map((h) => {
                    const md = statusByInstId.get(h.instrumentId);
                    const freshness = md?.freshness ?? "unavailable";
                    const badge = FRESHNESS_BADGE[freshness] ?? FRESHNESS_BADGE.unavailable;
                    return (
                      <tr
                        key={h.id}
                        className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <td className="py-3 pr-3 min-w-[140px]">
                          <p className="font-semibold" style={{ color: "var(--text-primary)" }}>
                            {h.name}
                          </p>
                          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {h.ticker} · {h.assetClass.replace("_", " ")}
                          </p>
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums">{h.quantity}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-mono tabular-nums">
                            {h.currentPrice !== null
                              ? formatInrExact(h.currentPrice)
                              : h.valuationStatus === "RESTRICTED"
                                ? "RESTRICTED"
                                : "UNAVAILABLE"}
                          </p>
                          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {h.priceSource}
                          </p>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {md?.verifiedPrice !== null && md?.priceDate ? (
                            <p className="text-[10px] mt-0.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
                              {formatInrExact(md.verifiedPrice)} · {md.priceDate} ({md.providerCode})
                            </p>
                          ) : (
                            <p className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                              No verified feed
                            </p>
                          )}
                        </td>
                        <td
                          className="py-3 pr-3 font-bold tabular-nums whitespace-nowrap"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {h.currentValue !== null ? (
                            formatInrCompact(h.currentValue)
                          ) : (
                            <span className="text-[11px] text-amber-300">
                              {h.valuationStatus === "RESTRICTED" ? "Restricted" : "Unavailable"}
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 font-semibold tabular-nums whitespace-nowrap ${
                            h.unrealizedPnl !== null && h.unrealizedPnl > 0
                              ? "text-[#34d399]"
                              : h.unrealizedPnl !== null && h.unrealizedPnl < 0
                                ? "text-rose-400"
                                : "text-[#8FA6CF]"
                          }`}
                        >
                          {h.unrealizedPnl !== null && h.unrealizedPnlPct !== null ? (
                            <>
                              {h.unrealizedPnl > 0 ? "+" : ""}
                              {formatInrCompact(h.unrealizedPnl)} ({h.unrealizedPnlPct.toFixed(2)}%)
                            </>
                          ) : (
                            "Unavailable"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-2 min-w-0 space-y-6">
          <AssetAllocation
            allocation={portfolio.allocation}
            isIllustrative={portfolio.isIllustrative}
          />

          {/* Market Data & Ingestion Transparency */}
          {marketDataRestricted && (
            <div className="glass-card p-6 space-y-2 border border-rose-400/25 bg-rose-500/[0.05]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                  Market Data Providers
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-rose-500/15 text-rose-300 border-rose-400/35">
                  RESTRICTED
                </span>
              </div>
              <p className="text-xs text-rose-200 font-medium">
                Personal AMFI feed disabled in Public Mode
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                AMFI NAVAll.txt is cleared for personal/local non-commercial use only. Public multi-user redistribution is restricted; paper portfolio holdings remain available.
              </p>
            </div>
          )}

          {!marketDataRestricted && marketDataError && (
            <div className="glass-card p-6 space-y-2 border border-amber-400/25">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                  Market Data Providers
                </h3>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="btn-secondary text-[11px] px-2.5 py-1"
                >
                  Retry
                </button>
              </div>
              <p className="text-[11px] text-amber-200">{marketDataError}</p>
            </div>
          )}

          {!marketDataRestricted && marketData && (
            <div className="glass-card p-6 space-y-3 min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                    Market Data Providers
                  </h3>
                  <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Official free daily NAV feed (personal/non-commercial)
                  </p>
                </div>
                {amfiAuthorized && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleAmfiSync()}
                    className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50 flex-shrink-0"
                  >
                    {syncing ? "Syncing..." : "Sync AMFI NAVs"}
                  </button>
                )}
              </div>

              {syncMessage && (
                <p className="text-[11px] rounded-xl bg-[#00C9F5]/10 border border-[#00C9F5]/30 px-3 py-2 text-[#8DEEFF]">
                  {syncMessage}
                </p>
              )}

              {marketData.latestJob ? (
                <div
                  className="rounded-xl border p-3 text-[11px] space-y-1"
                  style={{
                    background: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex justify-between gap-2">
                    <span style={{ color: "var(--text-muted)" }}>
                      Last Ingestion ({marketData.latestJob.providerCode})
                    </span>
                    <span className="font-bold" style={{ color: "var(--text-primary)" }}>
                      {marketData.latestJob.status}
                    </span>
                  </div>
                  <p className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                    Rows: {marketData.latestJob.totalRows} · Matched:{" "}
                    {marketData.latestJob.matchedCount} · Inserted:{" "}
                    {marketData.latestJob.insertedCount} · Unmatched:{" "}
                    {marketData.latestJob.unmatchedCount}
                  </p>
                </div>
              ) : (
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  No AMFI ingestion run recorded yet.
                </p>
              )}

              {/* AMFI Scheme Search (Personal/Local Use) */}
              {amfiAuthorized && (
                <div
                  className="pt-3 border-t space-y-2.5 min-w-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <p className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    AMFI Scheme Search (Personal/Local Use)
                  </p>
                  <form onSubmit={(e) => void handleAmfiSearch(e)} className="flex gap-2 min-w-0">
                    <input
                      type="text"
                      value={amfiQuery}
                      onChange={(e) => setAmfiQuery(e.target.value)}
                      placeholder="Search scheme name or code..."
                      className="flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-xs outline-none focus:border-[#00C9F5]"
                      style={{
                        background: "var(--bg-input)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="submit"
                      disabled={searchingAmfi}
                      className="btn-secondary text-[11px] px-3 py-1.5 flex-shrink-0"
                    >
                      {searchingAmfi ? "..." : "Search"}
                    </button>
                  </form>

                {amfiResults.length > 0 && (
                  <div className="w-full max-h-48 overflow-y-auto overflow-x-hidden space-y-1.5 pr-0.5">
                    {amfiResults.map((s) => (
                      <div
                        key={s.schemeCode}
                        className="w-full min-w-0 flex items-center justify-between gap-2 rounded-lg border p-2 text-[11px]"
                        style={{
                          background: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className="font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                            title={s.schemeName}
                          >
                            {s.schemeName}
                          </p>
                          <p
                            className="text-[10px] truncate tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Code: {s.schemeCode} · NAV ₹{s.lastNav} ({s.lastNavDate})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAddScheme(s.schemeCode)}
                          className="text-[10px] font-semibold text-[#00C9F5] hover:underline flex-shrink-0"
                        >
                          + Track
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {selectedHistory && (
                  <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/30 p-2.5 text-[11px]">
                    <p className="font-bold text-emerald-300">
                      NAV History: {selectedHistory.symbol} ({selectedHistory.rows.length} obs)
                    </p>
                    {selectedHistory.rows.slice(0, 3).map((r) => (
                      <p key={r.id} className="text-emerald-200/90 tabular-nums">
                        {r.priceDate}: ₹{r.price} ({r.priceType})
                      </p>
                    ))}
                  </div>
                )}
              </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
