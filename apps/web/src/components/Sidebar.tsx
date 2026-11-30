import { NavLink } from "react-router-dom";
import { FinoraBrandLogo } from "./FinoraBrandLogo";

const NAV_SECTIONS = [
  {
    title: "CORE WEALTH",
    items: [
      { to: "/", label: "Dashboard", icon: "📊" },
      { to: "/portfolio", label: "Portfolio", icon: "💼" },
      { to: "/market-watch", label: "Market Watch", icon: "📡" },
      { to: "/paper-trading", label: "Paper Trading", icon: "📈" },
      { to: "/goals", label: "Financial Goals", icon: "🎯" },
    ],
  },
  {
    title: "INTELLIGENCE & LEDGER",
    items: [
      { to: "/strategy", label: "Strategy & Sim", icon: "⚖️" },
      { to: "/risk", label: "Risk Analysis", icon: "🛡️" },
      { to: "/transactions", label: "Transactions", icon: "🧾" },
      { to: "/activity", label: "Activity Ledger", icon: "📜" },
      { to: "/reports", label: "Reports", icon: "📑" },
    ],
  },
  {
    title: "FINORA AI & ACCOUNT",
    items: [
      { to: "/ai-agent", label: "AI Wealth Agent", icon: "🤖" },
      { to: "/agent-control", label: "Agent Control", icon: "🎛️" },
      { to: "/onboarding", label: "Onboarding", icon: "🧭" },
      { to: "/auth", label: "Account & Auth", icon: "🔐" },
    ],
  },
];

export function Sidebar({
  open = false,
  onClose,
}: {
  open?: boolean;
  onClose?: () => void;
}) {
  return (
    <aside
      className={`fixed left-0 top-0 bottom-0 w-64 text-white flex flex-col z-40 border-r transition-transform duration-200 ${
        open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      }`}
      style={{
        background: "var(--bg-sidebar)",
        borderColor: "rgba(0, 201, 245, 0.16)",
      }}
    >
      {/* Official Brand Header */}
      <div
        className="px-4 py-4 border-b flex items-center justify-between gap-2"
        style={{ borderColor: "rgba(141, 238, 255, 0.14)" }}
      >
        <NavLink to="/" onClick={onClose} className="block focus:outline-none">
          <FinoraBrandLogo variant="full" surface="dark" />
        </NavLink>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-lg p-1.5 text-[#8DEEFF] hover:text-white hover:bg-white/10"
          >
            ✕
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p className="px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7183A8] mb-2">
              {section.title}
            </p>
            <div className="space-y-1">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onClose}
                  className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                >
                  <span className="text-base leading-none">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Brand Footer */}
      <div
        className="p-4 border-t"
        style={{ borderColor: "rgba(141, 238, 255, 0.14)" }}
      >
        <div
          className="rounded-xl p-3 border"
          style={{
            background: "linear-gradient(135deg, rgba(7, 87, 200, 0.25), rgba(0, 201, 245, 0.1))",
            borderColor: "rgba(0, 201, 245, 0.26)",
          }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-[#00C9F5] animate-pulse" />
            <span className="text-xs font-semibold text-[#8DEEFF]">
              Paper Portfolio Active
            </span>
          </div>
          <p className="text-[11px] text-[#9EB5DF] leading-relaxed">
            ₹0-cost local AI &amp; PostgreSQL wealth engine. No live orders.
          </p>
        </div>
      </div>
    </aside>
  );
}
