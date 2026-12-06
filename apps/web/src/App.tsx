import { Suspense, lazy, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { NivoraEndorsement } from "./components/NivoraEndorsement";
import { FinoraBrandLogo } from "./components/FinoraBrandLogo";
import { FinoraRobot } from "./components/robot/FinoraRobot";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { FinancialContextProvider } from "./context/FinancialContextProvider";
import { RobotProvider } from "./context/RobotContext";
import { ThemeProvider } from "./context/ThemeContext";

const LandingPage = lazy(() =>
  import("./pages/LandingPage").then((m) => ({ default: m.LandingPage })),
);
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const PortfolioPage = lazy(() =>
  import("./pages/PortfolioPage").then((m) => ({ default: m.PortfolioPage })),
);
const MarketWatchPage = lazy(() =>
  import("./pages/MarketWatchPage").then((m) => ({ default: m.MarketWatchPage })),
);
const PaperTradingPage = lazy(() =>
  import("./pages/PaperTradingPage").then((m) => ({ default: m.PaperTradingPage })),
);
const GoalsPage = lazy(() =>
  import("./pages/GoalsPage").then((m) => ({ default: m.GoalsPage })),
);
const StrategyPage = lazy(() =>
  import("./pages/StrategyPage").then((m) => ({ default: m.StrategyPage })),
);
const RiskAnalysisPage = lazy(() =>
  import("./pages/RiskAnalysisPage").then((m) => ({ default: m.RiskAnalysisPage })),
);
const TransactionsPage = lazy(() =>
  import("./pages/TransactionsPage").then((m) => ({ default: m.TransactionsPage })),
);
const ActivityPage = lazy(() =>
  import("./pages/ActivityPage").then((m) => ({ default: m.ActivityPage })),
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })),
);
const AIAgentPage = lazy(() =>
  import("./pages/AIAgentPage").then((m) => ({ default: m.AIAgentPage })),
);
const AgentControlPage = lazy(() =>
  import("./pages/AgentControlPage").then((m) => ({ default: m.AgentControlPage })),
);
const OnboardingPage = lazy(() =>
  import("./pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage })),
);
const AuthPage = lazy(() =>
  import("./pages/AuthPage").then((m) => ({ default: m.AuthPage })),
);

function RouteFallback() {
  return (
    <div className="space-y-5 animate-fade-in" aria-busy="true">
      <div className="glass-card p-5 flex items-center justify-between border-[#00C9F5]/20">
        <div className="space-y-2 w-1/2">
          <div className="h-3 w-28 rounded bg-[#00C9F5]/20 animate-pulse" />
          <div className="h-6 w-52 rounded-lg bg-[#0B1F52]/80 animate-pulse" />
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[11px] font-semibold text-[#8DEEFF] tracking-wide">
            Loading module...
          </span>
          <NivoraEndorsement variant="header" className="opacity-70" />
        </div>
      </div>
      <div className="h-64 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse" />
    </div>
  );
}

function AuthGateLoader() {
  return (
    <div className="min-h-screen bg-[#050E26] text-[#F1F6FF] flex flex-col items-center justify-center gap-4 p-6">
      <FinoraBrandLogo size="md" surface="dark" />
      <div className="flex items-center gap-2 text-xs font-semibold text-[#8DEEFF]">
        <span className="h-2 w-2 rounded-full bg-[#00C9F5] animate-pulse" />
        Verifying FINORA session...
      </div>
      <NivoraEndorsement variant="header" className="opacity-75" />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthGateLoader />;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/auth" state={{ from: location.pathname + location.search }} replace />;
  }

  return (
    <Layout>
      <Suspense fallback={<RouteFallback />}>{children}</Suspense>
      <FinoraRobot />
    </Layout>
  );
}

function PublicAuthRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthGateLoader />;
  }

  if (status === "authenticated") {
    const state = location.state as { from?: string } | null;
    const target = state?.from && state.from !== "/auth" ? state.from : "/dashboard";
    return <Navigate to={target} replace />;
  }

  return (
    <Suspense fallback={<AuthGateLoader />}>
      <AuthPage />
    </Suspense>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <FinancialContextProvider>
            <RobotProvider>
              <Routes>
                <Route
                  path="/"
                  element={
                    <Suspense fallback={<AuthGateLoader />}>
                      <LandingPage />
                    </Suspense>
                  }
                />
                <Route path="/auth" element={<PublicAuthRoute />} />

                <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
                <Route path="/portfolio" element={<RequireAuth><PortfolioPage /></RequireAuth>} />
                <Route path="/market-watch" element={<RequireAuth><MarketWatchPage /></RequireAuth>} />
                <Route path="/paper-trading" element={<RequireAuth><PaperTradingPage /></RequireAuth>} />
                <Route path="/goals" element={<RequireAuth><GoalsPage /></RequireAuth>} />
                <Route path="/strategy" element={<RequireAuth><StrategyPage /></RequireAuth>} />
                <Route path="/risk" element={<RequireAuth><RiskAnalysisPage /></RequireAuth>} />
                <Route path="/transactions" element={<RequireAuth><TransactionsPage /></RequireAuth>} />
                <Route path="/activity" element={<RequireAuth><ActivityPage /></RequireAuth>} />
                <Route path="/reports" element={<RequireAuth><ReportsPage /></RequireAuth>} />
                <Route path="/ai-agent" element={<RequireAuth><AIAgentPage /></RequireAuth>} />
                <Route path="/agent-control" element={<RequireAuth><AgentControlPage /></RequireAuth>} />
                <Route path="/onboarding" element={<RequireAuth><OnboardingPage /></RequireAuth>} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </RobotProvider>
          </FinancialContextProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
