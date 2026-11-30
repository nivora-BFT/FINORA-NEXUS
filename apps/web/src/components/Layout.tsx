import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/": { title: "Dashboard", subtitle: "Wealth Overview" },
  "/portfolio": { title: "Portfolio", subtitle: "Holdings, Cash & Allocation" },
  "/market-watch": { title: "Market Watch", subtitle: "Provider-Transparent Feed Engine" },
  "/paper-trading": { title: "Paper Trading", subtitle: "Simulated Execution Only" },
  "/goals": { title: "Financial Goals", subtitle: "Goal Tracking & Updates" },
  "/strategy": { title: "Strategy Architect", subtitle: "Deterministic Planning & Allocation" },
  "/risk": { title: "Risk Analysis", subtitle: "Concentration & Exposure" },
  "/transactions": { title: "Transactions", subtitle: "Immutable Fill Ledger" },
  "/activity": { title: "Activity", subtitle: "Portfolio Audit Log" },
  "/reports": { title: "Reports & Audit", subtitle: "Paper Statements & Exports" },
  "/ai-agent": { title: "AI Wealth Agent", subtitle: "Local Ollama Assistant" },
  "/agent-control": { title: "Mandate & Control", subtitle: "Paper Agent Approvals" },
  "/onboarding": { title: "Investor Profile", subtitle: "Onboarding & Risk Capacity" },
  "/auth": { title: "Account & Security", subtitle: "Session & Authentication" },
};

export function Layout({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const meta = ROUTE_META[location.pathname] ?? {
    title: "Finora",
    subtitle: "Wealth Management",
  };

  useEffect(() => {
    document.title = `${meta.title} — Finora`;
  }, [meta.title]);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Desktop sidebar */}
      <Sidebar />

      {/* Mobile sidebar overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[260px] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar mobile onNavigate={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 flex items-center justify-between px-4 md:px-8 border-b border-gray-200/80 bg-white/80 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            {/* Mobile menu toggle */}
            <button
              className="lg:hidden p-2 rounded-xl border border-gray-200 bg-white"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
            >
              <svg
                className="w-5 h-5 text-gray-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>

            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-900">{meta.title}</span>
              <span className="hidden sm:inline text-gray-400">·</span>
              <span className="hidden sm:inline text-xs text-gray-500">
                {meta.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
              ⚡ Paper / Illustrative
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 md:p-8 max-w-[1500px] mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
