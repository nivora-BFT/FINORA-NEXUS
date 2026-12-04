import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { NivoraEndorsement } from "./components/NivoraEndorsement";
import { FinoraRobot } from "./components/robot/FinoraRobot";
import { FinancialContextProvider } from "./context/FinancialContextProvider";
import { RobotProvider } from "./context/RobotContext";
import { ThemeProvider } from "./context/ThemeContext";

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

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <FinancialContextProvider>
          <RobotProvider>
            <Layout>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/portfolio" element={<PortfolioPage />} />
                  <Route path="/market-watch" element={<MarketWatchPage />} />
                  <Route path="/paper-trading" element={<PaperTradingPage />} />
                  <Route path="/goals" element={<GoalsPage />} />
                  <Route path="/strategy" element={<StrategyPage />} />
                  <Route path="/risk" element={<RiskAnalysisPage />} />
                  <Route path="/transactions" element={<TransactionsPage />} />
                  <Route path="/activity" element={<ActivityPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/ai-agent" element={<AIAgentPage />} />
                  <Route path="/agent-control" element={<AgentControlPage />} />
                  <Route path="/onboarding" element={<OnboardingPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </Layout>
            <FinoraRobot />
          </RobotProvider>
        </FinancialContextProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
