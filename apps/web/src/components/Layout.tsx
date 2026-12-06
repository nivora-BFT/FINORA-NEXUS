import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fetchMarketWatch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Sidebar } from "./Sidebar";
import { FinoraBrandLogo } from "./FinoraBrandLogo";
import { NivoraEndorsement } from "./NivoraEndorsement";
import { ThemeToggle } from "./ThemeToggle";

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Wealth Dashboard", subtitle: "Finora Multi-Asset Command Center" },
  "/portfolio": { title: "Portfolio & Holdings", subtitle: "Positions, allocation & unrealized P&L" },
  "/market-watch": { title: "Market Watch", subtitle: "Tracked NSE equities, ETFs & mutual funds" },
  "/paper-trading": { title: "Paper Trading", subtitle: "Simulated INR order execution" },
  "/goals": { title: "Financial Goals", subtitle: "Target milestones & SIP projections" },
  "/strategy": { title: "Strategy & Simulation", subtitle: "Rebalance & SIP what-if simulator" },
  "/risk": { title: "Risk & Guardrails", subtitle: "Concentration, volatility & policy checks" },
  "/transactions": { title: "Transactions", subtitle: "Executed paper orders & ledger entries" },
  "/activity": { title: "Activity Ledger", subtitle: "Audit trail & recent portfolio events" },
  "/reports": { title: "Reports & Analytics", subtitle: "Performance & risk exportable insights" },
  "/ai-agent": { title: "AI Wealth Agent", subtitle: "Local Ollama wealth intelligence" },
  "/agent-control": { title: "Agent Control", subtitle: "Policy limits & autonomous guardrails" },
  "/onboarding": { title: "Investor Onboarding", subtitle: "Risk profile & initial paper capital" },
  "/auth": { title: "Account & Auth", subtitle: "Local session & security settings" },
};

export function Layout({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("finora-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [marketOpen, setMarketOpen] = useState<boolean | null>(null);
  const { investor, backendStatus, backendError, refreshAuth, signOut } = useAuth();
  const userLabel =
    investor?.fullName || (investor?.email ? investor.email.split("@")[0] : "Investor");
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const toggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("finora-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const meta = ROUTE_META[pathname] ?? {
    title: "Finora",
    subtitle: "AI Wealth Intelligence",
  };

  useEffect(() => {
    document.title = `${meta.title} — Finora`;
  }, [meta.title]);

  useEffect(() => {
    if (backendStatus !== "online") {
      setMarketOpen(null);
      return;
    }
    let cancelled = false;
    void fetchMarketWatch()
      .then((res) => {
        if (!cancelled) setMarketOpen(res.marketOpen);
      })
      .catch(() => {
        if (!cancelled) setMarketOpen(null);
      });
    return () => {
      cancelled = true;
    };
  }, [backendStatus]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/market-watch?q=${encodeURIComponent(q)}` : "/market-watch");
  }

  return (
    <div className="min-h-screen flex overflow-x-hidden finora-telemetry-grid relative">
      <Sidebar
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleCollapse}
        onClose={() => setSidebarOpen(false)}
      />

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#06112F]/75 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={`flex-1 flex flex-col min-w-0 relative transition-all duration-200 ${
          sidebarCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        {/* Futuristic Topbar */}
        <header
          className="sticky top-0 z-20 backdrop-blur-xl border-b px-4 sm:px-6 lg:px-8 py-3"
          style={{
            background: "var(--bg-topbar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-3 max-w-[1540px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-xl p-2 border transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                ☰
              </button>
              <div className="lg:hidden flex items-center gap-2.5 min-w-0">
                <FinoraBrandLogo size="sm" />
                <span className="hidden sm:inline-flex">
                  <NivoraEndorsement variant="header" />
                </span>
              </div>

              <div className="hidden lg:block min-w-0 mr-2">
                <h2 className="text-sm font-bold tracking-tight truncate">
                  {meta.title}
                </h2>
                <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                  {meta.subtitle}
                </p>
              </div>

              {/* Search stocks & funds */}
              <form
                onSubmit={handleSearch}
                className="hidden md:flex items-center gap-2 rounded-xl px-3 py-1.5 border w-44 xl:w-72 transition-colors focus-within:border-[#00C9F5]"
                style={{
                  background: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-xs opacity-70" aria-hidden="true">
                  🔍
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stocks, funds..."
                  className="bg-transparent border-none outline-none text-xs w-full"
                  style={{ color: "var(--text-primary)" }}
                />
              </form>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              {/* Genuine Market Status Pill */}
              <span
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border"
                style={{
                  background:
                    marketOpen === true
                      ? "rgba(16, 185, 129, 0.12)"
                      : "rgba(245, 185, 40, 0.12)",
                  borderColor:
                    marketOpen === true
                      ? "rgba(16, 185, 129, 0.35)"
                      : "rgba(245, 185, 40, 0.35)",
                  color: marketOpen === true ? "#34d399" : "#F5B928",
                }}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    marketOpen === true ? "bg-emerald-400 animate-pulse" : "bg-[#F5B928]"
                  }`}
                />
                {marketOpen === true
                  ? "Markets Open · Ref/Feed"
                  : "Paper Mode · Delayed/Ref"}
              </span>

              <ThemeToggle />

              <Link
                to="/activity"
                aria-label="Activity notifications"
                title="Activity & Audit Trail"
                className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-xl border text-xs transition-colors hover:border-[#00C9F5]"
                style={{
                  background: "var(--bg-surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                🔔
              </Link>

              <Link
                to="/auth"
                className="hidden sm:inline-flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1 border text-xs font-semibold transition-colors hover:border-[#00C9F5]"
                style={{
                  background: "var(--bg-surface-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#0757C8] to-[#00C9F5] text-white text-[10px] font-bold flex items-center justify-center">
                  {userLabel.slice(0, 2).toUpperCase()}
                </span>
                <span className="max-w-[110px] truncate">{userLabel}</span>
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sign out of FINORA"
                className="rounded-xl px-2.5 py-1.5 border text-[11px] font-semibold transition-colors hover:border-rose-400/60 hover:text-rose-300"
                style={{
                  background: "var(--bg-surface-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
          <div className="finora-data-line mt-2.5 -mb-3 opacity-75" />
        </header>

        {/* Main Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-[1540px] w-full mx-auto">
          {(backendStatus === "offline" || backendStatus === "unconfigured") && (
            <div className="mb-5 rounded-2xl border border-[#F5B928]/40 bg-[#F5B928]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#FFD86B]">
                  {backendStatus === "unconfigured"
                    ? "Backend API Not Connected (Static Hosting Mode)"
                    : "Backend API Currently Unreachable"}
                </p>
                <p className="text-[11px] text-[#E6EEF8]">
                  {backendError ||
                    "Portfolio, paper-trading, and market-watch data require a running FINORA Fastify API (configure VITE_API_URL or run locally)."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshAuth()}
                className="rounded-xl px-3.5 py-1.5 text-xs font-semibold bg-[#F5B928]/20 text-[#FFD86B] border border-[#F5B928]/40 hover:bg-[#F5B928]/30 transition-colors self-start sm:self-auto flex-shrink-0"
              >
                Retry Connection
              </button>
            </div>
          )}
          <div key={pathname} className="animate-fade-in">
            {children}
          </div>
        </main>

        {/* Subtle Parent-Brand Footer */}
        <footer
          className="px-4 sm:px-6 lg:px-8 pt-4 pb-20 sm:pb-6 border-t max-w-[1540px] w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <NivoraEndorsement variant="footer" />
          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            Paper &amp; educational wealth terminal · Reference pricing only
          </span>
        </footer>
      </div>
    </div>
  );
}
