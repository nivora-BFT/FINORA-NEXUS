import { useEffect } from "react";
import { Link } from "react-router-dom";
import { FinoraBrandLogo } from "../components/FinoraBrandLogo";
import { NivoraEndorsement } from "../components/NivoraEndorsement";
import { useAuth } from "../context/AuthContext";

const PLATFORM_PILLARS = [
  {
    tag: "DETERMINISTIC QUANT",
    title: "Wealth Intelligence Engine",
    description:
      "Every CAGR, XIRR, Time-Weighted Return, allocation drift, and drawdown metric is computed deterministically in @finora/quant — never guessed by an LLM.",
    accent: "from-[#00C9F5]/20 to-[#087BEE]/10 border-[#00C9F5]/30",
    tagColor: "text-[#8DEEFF]",
  },
  {
    tag: "HUMAN-IN-THE-LOOP",
    title: "AI Wealth Agent & Guardrails",
    description:
      "Grounded AI explanations and portfolio proposals follow a strict PROPOSED → APPROVED → EXECUTED lifecycle with policy limits and kill-switch controls.",
    accent: "from-[#087BEE]/20 to-[#0B1F52]/40 border-[#087BEE]/35",
    tagColor: "text-[#60A5FA]",
  },
  {
    tag: "PORTFOLIO COMMAND",
    title: "Multi-Asset Portfolio Management",
    description:
      "Track equity, ETF, mutual fund (AMFI), REIT, InvIT, and G-Sec paper positions with cost basis, unrealized P&L, and explicit price provenance.",
    accent: "from-[#F5B928]/15 to-[#0B1F52]/40 border-[#F5B928]/30",
    tagColor: "text-[#FFD86B]",
  },
  {
    tag: "MARKET PROVENANCE",
    title: "Multi-Asset Market Intelligence",
    description:
      "Market Watch distinguishes LIVE, DELAYED, STALE, DEMO, and UNAVAILABLE feeds with exchange-attributed timestamps and storage entitlement checks.",
    accent: "from-emerald-500/15 to-[#0B1F52]/40 border-emerald-400/30",
    tagColor: "text-emerald-300",
  },
  {
    tag: "RISK & STRATEGY",
    title: "Risk Analysis & Strategy Sim",
    description:
      "Detect single-asset concentration breaches, inspect volatility and drawdown, compare target allocations, and run SIP what-if simulations.",
    accent: "from-[#00C9F5]/15 to-[#0B1F52]/40 border-[#00C9F5]/25",
    tagColor: "text-[#8DEEFF]",
  },
  {
    tag: "GOALS & PAPER TRADING",
    title: "Financial Goals & Paper Orders",
    description:
      "Model milestone targets with inflation-adjusted scenarios and practice INR order execution in a safe paper ledger with zero real-money risk.",
    accent: "from-[#F5B928]/15 to-[#087BEE]/10 border-[#F5B928]/25",
    tagColor: "text-[#FFD86B]",
  },
];

const COMPANION_SHOWCASE = [
  {
    title: "Portfolio Briefing",
    subtitle: "Holdings, cash balance & allocation clarity",
    image: "/assets/robot/finora-v2/gestures/presenting.png",
    badge: "Portfolio & Reports",
    accent: "border-[#00C9F5]/30 from-[#00C9F5]/12 to-[#071B49]/75",
  },
  {
    title: "Risk & Strategy Thinking",
    subtitle: "Concentration checks & allocation drift",
    image: "/assets/robot/finora-v2/actions/thinking-pose.png",
    badge: "Deterministic Guardrails",
    accent: "border-[#087BEE]/35 from-[#087BEE]/15 to-[#071B49]/75",
  },
  {
    title: "Market Provenance Watch",
    subtitle: "LIVE · DELAYED · STALE · UNAVAILABLE",
    image: "/assets/robot/finora-v2/gestures/pointing.png",
    badge: "Market Intelligence",
    accent: "border-emerald-400/30 from-emerald-500/10 to-[#071B49]/75",
  },
  {
    title: "Human-Approved Execution",
    subtitle: "Paper-only INR orders after explicit approval",
    image: "/assets/robot/finora-v2/gestures/thumbs-up.png",
    badge: "Approval Gate",
    accent: "border-[#F5B928]/35 from-[#F5B928]/12 to-[#071B49]/75",
  },
];

const SECURITY_PRINCIPLES = [
  {
    title: "Verified Identity & Isolation",
    detail:
      "Firebase Authentication (Google & Email/Password) and HttpOnly session cookies with CSRF protection. Investor IDs are derived strictly server-side.",
  },
  {
    title: "Mandatory Human Approval",
    detail:
      "Autonomous proposals cannot execute without explicit investor approval, active mandate verification, and idempotent order checks.",
  },
  {
    title: "Zero Real-Money Execution",
    detail:
      "FINORA NEXUS is a paper-trading and educational wealth intelligence platform. No real broker connections or live capital transfers occur.",
  },
  {
    title: "Honest Data Provenance",
    detail:
      "When market data or backend services are unavailable, FINORA displays explicit unavailable states rather than fabricated prices or simulated returns.",
  },
];

export function LandingPage() {
  const { status } = useAuth();
  const isAuthed = status === "authenticated";

  useEffect(() => {
    document.title = "FINORA NEXUS — Autonomous Wealth Intelligence";
  }, []);

  return (
    <div className="min-h-screen bg-[#040B20] text-[#F1F6FF] flex flex-col relative overflow-x-hidden finora-telemetry-grid">
      {/* Ambient futuristic radial glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 -top-44 h-[460px] bg-gradient-to-b from-[#00C9F5]/20 via-[#087BEE]/12 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-[-120px] top-24 h-[420px] w-[420px] rounded-full bg-[#00C9F5]/12 blur-[120px]"
      />

      {/* Public Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#040B20]/85 border-b border-[#00C9F5]/18">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 focus:outline-none">
              <FinoraBrandLogo size="sm" surface="dark" />
            </Link>
            <span className="hidden md:inline-flex">
              <NivoraEndorsement variant="header" />
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#B4C8EA]">
            <a href="#platform" className="hover:text-[#00C9F5] transition-colors">
              Platform
            </a>
            <a href="#companion" className="hover:text-[#00C9F5] transition-colors">
              AI Companion
            </a>
            <a href="#capabilities" className="hover:text-[#00C9F5] transition-colors">
              Capabilities
            </a>
            <a href="#security" className="hover:text-[#00C9F5] transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthed ? (
              <Link
                to="/dashboard"
                className="rounded-xl px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_6px_20px_rgba(0,201,245,0.28)] hover:brightness-110 transition-all"
              >
                Open Dashboard →
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#D4E4FF] border border-[#00C9F5]/30 hover:border-[#00C9F5] hover:bg-[#00C9F5]/10 transition-all"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="rounded-xl px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_6px_20px_rgba(0,201,245,0.28)] hover:brightness-110 transition-all"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Prominent FINORA Robot Mascot */}
        <section
          id="platform"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Hero Copy & CTAs */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold tracking-wider uppercase border border-[#00C9F5]/40 bg-[#071B49]/85 text-[#8DEEFF] shadow-[0_0_24px_rgba(0,201,245,0.16)]">
                <span className="h-2 w-2 rounded-full bg-[#00C9F5] animate-pulse" />
                FINORA NEXUS · Paper &amp; Educational Wealth Terminal
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.07] text-white">
                Autonomous Wealth Intelligence,{" "}
                <span className="bg-gradient-to-r from-[#00C9F5] via-[#60A5FA] to-[#F5B928] bg-clip-text text-transparent">
                  Grounded in Deterministic Math.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#B8CCE9] max-w-xl leading-relaxed">
                Meet <strong className="text-white font-semibold">FINORA</strong> — your futuristic
                wealth intelligence companion combining a deterministic quantitative engine,
                local-first AI explanations, policy-checked market provenance, and human-approved
                paper trading.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isAuthed ? (
                  <Link
                    to="/dashboard"
                    className="rounded-xl px-6 py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_12px_32px_rgba(0,201,245,0.34)] hover:brightness-110 transition-all"
                  >
                    Launch Wealth Dashboard →
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/auth?mode=register"
                      className="rounded-xl px-6 py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_12px_32px_rgba(0,201,245,0.34)] hover:brightness-110 transition-all"
                    >
                      Get Started →
                    </Link>
                    <a
                      href="#companion"
                      className="rounded-xl px-6 py-3.5 text-sm font-semibold text-[#E2EEFF] border border-[#00C9F5]/40 bg-[#071B49]/75 hover:border-[#00C9F5] hover:bg-[#0B1F52] transition-all"
                    >
                      Explore FINORA
                    </a>
                    <Link
                      to="/auth"
                      className="rounded-xl px-4 py-3 text-xs font-semibold text-[#8DEEFF] hover:text-white transition-colors"
                    >
                      Sign In
                    </Link>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 max-w-xl">
                <div className="rounded-xl border border-[#00C9F5]/25 bg-[#071B49]/65 px-3.5 py-2.5 backdrop-blur-md">
                  <p className="text-[10px] uppercase tracking-wider text-[#8DEEFF] font-semibold">
                    Quant Engine
                  </p>
                  <p className="text-xs font-bold text-white mt-0.5">XIRR · TWR · CAGR</p>
                </div>
                <div className="rounded-xl border border-[#F5B928]/30 bg-[#071B49]/65 px-3.5 py-2.5 backdrop-blur-md">
                  <p className="text-[10px] uppercase tracking-wider text-[#FFD86B] font-semibold">
                    Execution Model
                  </p>
                  <p className="text-xs font-bold text-white mt-0.5">Paper-Only · INR</p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl border border-emerald-400/30 bg-[#071B49]/65 px-3.5 py-2.5 backdrop-blur-md">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
                    AI Governance
                  </p>
                  <p className="text-xs font-bold text-white mt-0.5">Human-Approved</p>
                </div>
              </div>
            </div>

            {/* Hero Robot Holographic Stage & Supporting Dashboard Visuals */}
            <div className="lg:col-span-6">
              <div className="relative rounded-3xl border border-[#00C9F5]/35 bg-gradient-to-br from-[#0A2259]/90 via-[#06153A]/95 to-[#040B20]/95 p-5 sm:p-7 shadow-[0_24px_80px_rgba(0,201,245,0.22)] overflow-hidden">
                {/* Holographic aura rings behind robot */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(0,201,245,0.28),transparent_62%)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-64 w-64 sm:h-80 sm:w-80 rounded-full border border-[#00C9F5]/25"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-48 w-48 sm:h-60 sm:w-60 rounded-full border border-[#F5B928]/20"
                />

                {/* Top stage status bar */}
                <div className="relative z-10 flex items-center justify-between gap-2 pb-2">
                  <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 bg-[#050E26]/80 border border-[#00C9F5]/30">
                    <span className="h-2 w-2 rounded-full bg-[#00C9F5] animate-pulse" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#8DEEFF]">
                      FINORA AI Companion
                    </span>
                  </div>
                  <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold border border-[#F5B928]/40 bg-[#F5B928]/12 text-[#FFD86B]">
                    Zero Real-Money Risk
                  </span>
                </div>

                {/* Large Prominent FINORA Robot Mascot */}
                <div className="relative z-10 flex flex-col items-center justify-center py-2 sm:py-4">
                  <img
                    src="/assets/robot/finora-v2/gestures/waving.png"
                    alt="FINORA AI Wealth Robot Mascot"
                    className="h-64 sm:h-80 lg:h-[340px] w-auto object-contain select-none finora-robot-bob drop-shadow-[0_22px_48px_rgba(0,201,245,0.38)]"
                  />
                </div>

                {/* Supporting Wealth-Dashboard Visual Cards */}
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {/* Card 1: Multi-Asset Telemetry Preview */}
                  <div className="rounded-2xl border border-[#00C9F5]/25 bg-[#050E26]/85 backdrop-blur-md p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8DEEFF]">
                        Portfolio Architecture
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-300">
                        Multi-Asset
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 h-2 rounded-full overflow-hidden bg-[#0B1F52]">
                      <div className="h-full w-[42%] bg-[#00C9F5]" />
                      <div className="h-full w-[26%] bg-[#087BEE]" />
                      <div className="h-full w-[18%] bg-[#F5B928]" />
                      <div className="h-full w-[14%] bg-emerald-400" />
                    </div>
                    <p className="text-[11px] text-[#B4C8EA]">
                      Equities · Mutual Funds · Gold · Paper Cash
                    </p>
                  </div>

                  {/* Card 2: Approval Pipeline Preview */}
                  <div className="rounded-2xl border border-[#F5B928]/30 bg-[#050E26]/85 backdrop-blur-md p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFD86B]">
                        Agent Control Gate
                      </span>
                      <span className="text-[10px] font-semibold text-[#8DEEFF]">
                        Human-Approved
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded bg-[#087BEE]/25 text-[#8DEEFF] border border-[#087BEE]/40">
                        PROPOSED
                      </span>
                      <span className="text-[#8FA6CF]">→</span>
                      <span className="px-2 py-0.5 rounded bg-[#F5B928]/20 text-[#FFD86B] border border-[#F5B928]/40">
                        APPROVED
                      </span>
                      <span className="text-[#8FA6CF]">→</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                        PAPER
                      </span>
                    </div>
                    <p className="text-[11px] text-[#B4C8EA]">
                      Strict policy limits &amp; kill-switch ready
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINORA Robot Companion & Wealth-Dashboard Visuals Showcase */}
        <section
          id="companion"
          className="border-t border-[#00C9F5]/15 bg-[#061334]/70 py-14 lg:py-18"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#00C9F5]">
                  Meet Your FINORA Companion
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  Context-aware guidance across every wealth screen
                </h2>
                <p className="text-sm text-[#B4C8EA]">
                  FINORA adapts to your active workspace — explaining portfolio holdings, risk
                  guardrails, market provenance, and paper proposals without ever fabricating
                  numbers.
                </p>
              </div>
              <Link
                to={isAuthed ? "/dashboard" : "/auth?mode=register"}
                className="inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_6px_20px_rgba(0,201,245,0.25)] hover:brightness-110 transition-all self-start md:self-auto"
              >
                {isAuthed ? "Open Workspace →" : "Try FINORA Workspace →"}
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {COMPANION_SHOWCASE.map((card) => (
                <div
                  key={card.title}
                  className={`rounded-2xl border bg-gradient-to-b p-5 flex flex-col items-center text-center backdrop-blur-md transition-transform duration-200 hover:-translate-y-1 ${card.accent}`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#040B20]/75 text-[#8DEEFF] border border-[#00C9F5]/25">
                    {card.badge}
                  </span>
                  <div className="my-4 h-36 flex items-center justify-center">
                    <img
                      src={card.image}
                      alt={card.title}
                      className="h-36 w-auto object-contain select-none drop-shadow-[0_12px_24px_rgba(0,201,245,0.28)]"
                    />
                  </div>
                  <h3 className="text-sm font-bold text-white">{card.title}</h3>
                  <p className="text-xs text-[#B8CCE9] mt-1 leading-relaxed">{card.subtitle}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="border-t border-[#00C9F5]/15 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#00C9F5]">
                Unified Wealth Modules
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Everything needed for structured, transparent wealth analysis
              </h2>
              <p className="text-sm text-[#B4C8EA]">
                Twelve integrated modules built around deterministic accounting, risk guardrails,
                and honest data attribution.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {PLATFORM_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className={`rounded-2xl border bg-gradient-to-br p-5 transition-transform duration-200 hover:-translate-y-0.5 ${pillar.accent}`}
                >
                  <p className={`text-[10px] font-bold tracking-widest uppercase ${pillar.tagColor}`}>
                    {pillar.tag}
                  </p>
                  <h3 className="text-base font-bold text-white mt-2">{pillar.title}</h3>
                  <p className="text-xs sm:text-sm text-[#C3D5F2] mt-2 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Security & Principles */}
        <section
          id="security"
          className="border-t border-[#00C9F5]/15 bg-[#061334]/55 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B928]">
                  Privacy, Security &amp; Governance
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  Built on explicit consent, isolation, and honest telemetry
                </h2>
              </div>
              <Link
                to={isAuthed ? "/dashboard" : "/auth?mode=register"}
                className="inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0757C8] to-[#00C9F5] shadow-[0_6px_20px_rgba(0,201,245,0.25)] hover:brightness-110 transition-all self-start md:self-auto"
              >
                {isAuthed ? "Go to Dashboard →" : "Create Investor Account →"}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SECURITY_PRINCIPLES.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#00C9F5]/20 bg-[#071B49]/65 p-5 space-y-1.5"
                >
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#00C9F5]" />
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#B4C8EA] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#00C9F5]/15 bg-[#030818] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <FinoraBrandLogo size="sm" surface="dark" />
            <NivoraEndorsement variant="footer" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#9EB5DC]">
            <Link to="/auth" className="hover:text-[#00C9F5] transition-colors">
              Sign In
            </Link>
            <Link to="/auth?mode=register" className="hover:text-[#00C9F5] transition-colors">
              Get Started
            </Link>
            <span className="text-[#7B93BC]">
              Paper &amp; educational wealth terminal · Not SEBI-registered investment advice
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
