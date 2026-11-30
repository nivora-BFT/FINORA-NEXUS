import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { FinoraBrandLogo } from "./FinoraBrandLogo";
import { ThemeToggle } from "./ThemeToggle";

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/": { title: "Wealth Dashboard", subtitle: "Finora Multi-Asset Command Center" },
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
  const { pathname } = useLocation();
  const meta = ROUTE_META[pathname] ?? {
    title: "Finora",
    subtitle: "AI Wealth Intelligence",
  };

  useEffect(() => {
    document.title = `${meta.title} — Finora`;
  }, [meta.title]);

  return (
    <div className="min-h-screen flex overflow-x-hidden finora-telemetry-grid relative">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#06112F]/75 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex-1 lg:ml-64 flex flex-col min-w-0 relative">
        {/* Topbar */}
        <header
          className="sticky top-0 z-20 backdrop-blur-xl border-b px-4 sm:px-6 lg:px-8 py-3"
          style={{
            background: "var(--bg-topbar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-3 max-w-[1440px] mx-auto">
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
              <div className="lg:hidden">
                <FinoraBrandLogo size="sm" />
              </div>
              <div className="min-w-0 hidden sm:block lg:block">
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    {meta.title}
                  </h1>
                  <span className="hidden xl:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#00C9F5]/10 text-[#00C9F5] border border-[#00C9F5]/25">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#00C9F5] animate-pulse" />
                    COMMAND CENTER
                  </span>
                </div>
                <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                  {meta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              <span
                className="hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border"
                style={{
                  background: "rgba(245, 185, 40, 0.12)",
                  borderColor: "rgba(245, 185, 40, 0.35)",
                  color: "#F5B928",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B928]" />
                Paper Mode · INR
              </span>
              <ThemeToggle />
            </div>
          </div>
          <div className="finora-data-line mt-2.5 -mb-3 opacity-70" />
        </header>

        {/* Main Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-24 max-w-[1440px] w-full mx-auto">
          <div key={pathname} className="animate-fade-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
