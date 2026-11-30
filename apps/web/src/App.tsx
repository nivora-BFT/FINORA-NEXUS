import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { PortfolioPage } from "./pages/PortfolioPage";
import { PaperTradingPage } from "./pages/PaperTradingPage";
import { GoalsPage } from "./pages/GoalsPage";
import { RiskAnalysisPage } from "./pages/RiskAnalysisPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { ActivityPage } from "./pages/ActivityPage";
import { AIAgentPage } from "./pages/AIAgentPage";

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/paper-trading" element={<PaperTradingPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/risk" element={<RiskAnalysisPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/ai-agent" element={<AIAgentPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
