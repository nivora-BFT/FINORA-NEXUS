import { NavLink } from "react-router-dom";

const NAV_SECTIONS = [
  {
    label: "MAIN",
    items: [
      { to: "/", icon: "📊", label: "Dashboard", end: true },
      { to: "/portfolio", icon: "💼", label: "Portfolio" },
      { to: "/market-watch", icon: "📡", label: "Market Watch" },
      { to: "/paper-trading", icon: "📝", label: "Paper Trading" },
    ],
  },
  {
    label: "WEALTH & LEDGER",
    items: [
      { to: "/goals", icon: "🎯", label: "Financial Goals" },
      { to: "/strategy", icon: "🧩", label: "Strategy Architect" },
      { to: "/risk", icon: "🛡️", label: "Risk Analysis" },
      { to: "/transactions", icon: "📒", label: "Transactions" },
      { to: "/activity", icon: "📋", label: "Activity" },
      { to: "/reports", icon: "📑", label: "Reports & Audit" },
    ],
  },
  {
    label: "AI & TOOLS",
    items: [
      { to: "/ai-agent", icon: "🤖", label: "AI Wealth Agent" },
      { to: "/agent-control", icon: "⚙️", label: "Mandate & Control" },
      { to: "/onboarding", icon: "🧭", label: "Investor Profile" },
      { to: "/auth", icon: "🔐", label: "Account & Security" },
    ],
  },
];

export function Sidebar({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <aside
      className={`${
        mobile ? "flex h-full" : "hidden lg:flex"
      } w-[260px] flex-col bg-gradient-sidebar flex-shrink-0 overflow-y-auto`}
    >
      {/* Brand */}
      <div className="flex items-center gap-3 px-6 py-6">
        <img
          src="/assets/finora-emblem.png"
          alt="Finora"
          className="w-9 h-9 rounded-xl"
        />
        <span className="text-white text-xl font-extrabold tracking-tight">
          Finora
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 pb-6 space-y-6" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="px-4 pb-2 text-[10px] font-bold tracking-[1.5px] text-gray-500 uppercase">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `nav-item w-full ${isActive ? "active" : ""}`
                  }
                >
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Profile */}
      <div className="border-t border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-finora-blue to-finora-violet flex items-center justify-center text-white font-bold text-sm">
            N
          </div>
          <div>
            <p className="text-white text-sm font-semibold">Nivas B</p>
            <p className="text-gray-500 text-[11px]">Paper / Demo Mode</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
