import { NavLink } from "react-router-dom";
import { FinoraBrandLogo } from "./FinoraBrandLogo";
import { NivoraEndorsement } from "./NivoraEndorsement";

function NavIcon({ name }: { name: string }) {
  const cls = "w-4 h-4 flex-shrink-0";
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: cls,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "portfolio":
      return (
        <svg {...props}>
          <path d="M21 12a9 9 0 1 1-9-9v9Z" />
          <path d="M15.5 3.5A9 9 0 0 1 20.5 8.5H15.5Z" />
        </svg>
      );
    case "market":
      return (
        <svg {...props}>
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M17 7h4v4" />
        </svg>
      );
    case "trading":
      return (
        <svg {...props}>
          <path d="M7 16V4m0 0L3 8m4-4l4 4" />
          <path d="M17 8v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    case "goals":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      );
    case "strategy":
      return (
        <svg {...props}>
          <path d="M12 3v18" />
          <path d="M5 7h14" />
          <path d="M5 7l-2 6h4l-2-6Z" />
          <path d="M19 7l-2 6h4l-2-6Z" />
        </svg>
      );
    case "risk":
      return (
        <svg {...props}>
          <path d="M12 3l8 3.5v5.5c0 4.5-3.4 8.3-8 9.5-4.6-1.2-8-5-8-9.5V6.5L12 3Z" />
          <path d="M12 8v4m0 4h.01" />
        </svg>
      );
    case "transactions":
      return (
        <svg {...props}>
          <path d="M4 5h16M4 10h16M4 15h10M4 20h7" />
        </svg>
      );
    case "activity":
      return (
        <svg {...props}>
          <path d="M3 12h4l3-7 4 14 3-7h4" />
        </svg>
      );
    case "reports":
      return (
        <svg {...props}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      );
    case "ai":
      return (
        <svg {...props}>
          <rect x="4" y="6" width="16" height="12" rx="3" />
          <path d="M12 2v4M9 11h.01M15 11h.01M9 15h6" />
        </svg>
      );
    case "control":
      return (
        <svg {...props}>
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
          <path d="M2 14h4M10 8h4M18 16h4" />
        </svg>
      );
    case "onboarding":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M14.5 9.5l-2 5-5 2 2-5 5-2Z" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      );
  }
}

const NAV_SECTIONS = [
  {
    title: "WEALTH",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { to: "/portfolio", label: "Portfolio", icon: "portfolio" },
      { to: "/market-watch", label: "Market Watch", icon: "market" },
      { to: "/paper-trading", label: "Paper Trading", icon: "trading" },
      { to: "/goals", label: "Financial Goals", icon: "goals" },
    ],
  },
  {
    title: "INTELLIGENCE",
    items: [
      { to: "/strategy", label: "Strategy & Sim", icon: "strategy" },
      { to: "/risk", label: "Risk Analysis", icon: "risk" },
      { to: "/transactions", label: "Transactions", icon: "transactions" },
      { to: "/activity", label: "Activity Ledger", icon: "activity" },
      { to: "/reports", label: "Reports", icon: "reports" },
    ],
  },
  {
    title: "ACCOUNT",
    items: [
      { to: "/ai-agent", label: "AI Wealth Agent", icon: "ai" },
      { to: "/agent-control", label: "Agent Control", icon: "control" },
      { to: "/onboarding", label: "Onboarding", icon: "onboarding" },
      { to: "/auth", label: "Account & Auth", icon: "auth" },
    ],
  },
];

export function Sidebar({
  open = false,
  collapsed = false,
  onToggleCollapse,
  onClose,
}: {
  open?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onClose?: () => void;
}) {
  return (
    <aside
      className={`fixed left-0 top-0 bottom-0 text-white flex flex-col z-40 border-r transition-all duration-200 ${
        collapsed ? "w-64 lg:w-20" : "w-64"
      } ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      style={{
        background: "var(--bg-sidebar)",
        borderColor: "rgba(0, 201, 245, 0.16)",
      }}
    >
      {/* Official Brand Header */}
      <div
        className={`px-3.5 py-4 border-b flex items-center ${
          collapsed
            ? "lg:flex-col lg:justify-center lg:py-3 justify-between"
            : "justify-between"
        } gap-2`}
        style={{ borderColor: "rgba(141, 238, 255, 0.14)" }}
      >
        <div className={collapsed ? "flex justify-center" : "space-y-1.5 min-w-0"}>
          <NavLink to="/dashboard" onClick={onClose} className="block focus:outline-none">
            <FinoraBrandLogo size="md" collapsed={collapsed} surface="dark" />
          </NavLink>
          {!collapsed && (
            <div className="pl-1">
              <NivoraEndorsement variant="header" />
            </div>
          )}
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex items-center justify-center rounded-lg h-7 w-7 text-xs text-[#8DEEFF] hover:text-white hover:bg-white/10 border border-[#00C9F5]/20 flex-shrink-0"
          >
            {collapsed ? "»" : "«"}
          </button>
        )}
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
      <nav className="flex-1 px-2.5 py-4 overflow-y-auto space-y-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            {!collapsed && (
              <p className="px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7183A8] mb-2">
                {section.title}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onClose}
                  title={item.label}
                  className={({ isActive }) =>
                    `nav-item relative ${collapsed ? "lg:justify-center lg:px-2" : ""} ${isActive ? "active" : ""}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#00C9F5] shadow-[0_0_12px_#00C9F5]"
                        />
                      )}
                      <span className={isActive ? "text-[#00C9F5]" : "text-[#7183A8]"}>
                        <NavIcon name={item.icon} />
                      </span>
                      <span className={collapsed ? "lg:hidden" : ""}>{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Brand Footer */}
      {!collapsed && (
        <div
          className="p-4 border-t"
          style={{ borderColor: "rgba(141, 238, 255, 0.14)" }}
        >
          <div
            className="rounded-xl p-3 border"
            style={{
              background:
                "linear-gradient(135deg, rgba(7, 87, 200, 0.25), rgba(0, 201, 245, 0.1))",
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
            <div className="mt-2 pt-2 border-t border-[#00C9F5]/15">
              <NivoraEndorsement variant="about" />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
