import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  fetchMarketWatch,
  fetchPortfolioSummary,
  fetchRiskReport,
  formatInrCompact,
} from "../lib/api";

export type RobotExpression =
  | "idle"
  | "happy"
  | "excited"
  | "thinking"
  | "surprised"
  | "winking"
  | "thumbs-up"
  | "pointing"
  | "victory"
  | "presenting";

export interface FinancialPageContext {
  route: string;
  pageTitle: string;
  summary: string;
  highlights: string[];
  suggestedQuestions: string[];
  recommendedExpression: RobotExpression;
}

interface FinancialContextValue {
  pageContext: FinancialPageContext;
  refreshContext: () => void;
}

const ROUTE_DEFAULTS: Record<
  string,
  {
    pageTitle: string;
    questions: string[];
    expression: RobotExpression;
    fallbackSummary: string;
  }
> = {
  "/dashboard": {
    pageTitle: "Wealth Dashboard",
    questions: [
      "Summarize my current paper portfolio and top holding",
      "How much paper cash is uninvested right now?",
      "Which risk metrics are currently unavailable and why?",
    ],
    expression: "happy",
    fallbackSummary: "Would you like me to explain your portfolio?",
  },
  "/portfolio": {
    pageTitle: "Portfolio & Holdings",
    questions: [
      "Explain my largest holding concentration",
      "Break down my equity vs cash allocation",
      "What is my unrealized P&L on paper holdings?",
    ],
    expression: "presenting",
    fallbackSummary: "Would you like to understand your holdings and returns?",
  },
  "/market-watch": {
    pageTitle: "Market Watch",
    questions: [
      "Which tracked instruments have fresh vs stale prices?",
      "Explain the market-data sources used in Finora",
      "How do reference prices affect my portfolio valuation?",
    ],
    expression: "pointing",
    fallbackSummary: "Would you like me to explain the latest available market movements?",
  },
  "/paper-trading": {
    pageTitle: "Paper Trading",
    questions: [
      "How much paper cash is available for a simulated order?",
      "What happens to my concentration if I buy more of my top stock?",
      "Remind me of the paper trading rules in Finora",
    ],
    expression: "thumbs-up",
    fallbackSummary: "Simulated INR order execution without real-money broker orders.",
  },
  "/goals": {
    pageTitle: "Financial Goals",
    questions: [
      "How close am I to my current financial goals?",
      "Explain how SIP projections are calculated",
      "Which goal needs the highest monthly contribution?",
    ],
    expression: "victory",
    fallbackSummary: "Would you like to review your goal progress?",
  },
  "/strategy": {
    pageTitle: "Strategy & Simulation",
    questions: [
      "Explain how rebalancing improves concentration risk",
      "What does a conservative vs balanced target mix look like?",
      "Are strategy simulations guaranteed returns?",
    ],
    expression: "thinking",
    fallbackSummary: "Target allocation comparison and SIP what-if simulation.",
  },
  "/risk": {
    pageTitle: "Risk & Guardrails",
    questions: [
      "Do I have any concentration guardrail breaches right now?",
      "Why are Sharpe ratio and Beta marked unavailable?",
      "How can I reduce single-stock concentration?",
    ],
    expression: "presenting",
    fallbackSummary: "I can explain your portfolio risk and exposure.",
  },
  "/transactions": {
    pageTitle: "Transactions",
    questions: [
      "Summarize my recent simulated buy/sell orders",
      "How do transaction prices relate to average cost?",
    ],
    expression: "happy",
    fallbackSummary: "Executed paper order ledger in INR.",
  },
  "/activity": {
    pageTitle: "Activity Ledger",
    questions: [
      "What were the most recent actions in my portfolio?",
      "Explain how Finora logs portfolio audit events",
    ],
    expression: "winking",
    fallbackSummary: "Chronological audit trail of portfolio and AI events.",
  },
  "/reports": {
    pageTitle: "Reports & Analytics",
    questions: [
      "What data is included in my Finora portfolio report?",
      "Which performance metrics are illustrative vs verified?",
    ],
    expression: "presenting",
    fallbackSummary: "Exportable wealth, risk, and valuation reports.",
  },
  "/ai-agent": {
    pageTitle: "AI Wealth Agent",
    questions: [
      "Give me a complete grounded review of my portfolio",
      "What are the main risks in my current allocation?",
    ],
    expression: "excited",
    fallbackSummary: "Full-screen local Ollama AI wealth assistant.",
  },
  "/agent-control": {
    pageTitle: "Agent Control",
    questions: [
      "What guardrails constrain Finora's AI agent?",
      "Can Finora place real-money orders automatically?",
    ],
    expression: "thumbs-up",
    fallbackSummary: "Guardrail limits, policy thresholds, and safety controls.",
  },
  "/onboarding": {
    pageTitle: "Investor Onboarding",
    questions: [
      "How does my risk profile affect Finora's guidance?",
      "Explain what paper capital means",
    ],
    expression: "happy",
    fallbackSummary: "Investor risk profile and paper capital setup.",
  },
  "/auth": {
    pageTitle: "Account & Auth",
    questions: [
      "How is my local Finora session secured?",
      "Does Finora send my data to paid cloud servers?",
    ],
    expression: "winking",
    fallbackSummary: "Local session management and account settings.",
  },
};

const FinancialContext = createContext<FinancialContextValue | null>(null);

export function FinancialContextProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { status: authStatus, backendStatus } = useAuth();
  const [highlights, setHighlights] = useState<string[]>([]);
  const [dynamicSummary, setDynamicSummary] = useState<string | null>(null);
  const [dynamicExpression, setDynamicExpression] =
    useState<RobotExpression | null>(null);
  const [tick, setTick] = useState(0);

  const refreshContext = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (authStatus !== "authenticated" || backendStatus !== "online") {
      setHighlights([]);
      setDynamicSummary(null);
      setDynamicExpression(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const [summary, risk, market] = await Promise.allSettled([
          fetchPortfolioSummary(),
          fetchRiskReport(),
          pathname === "/market-watch" ? fetchMarketWatch() : Promise.resolve(null),
        ]);

        if (cancelled) return;
        const nextHighlights: string[] = [];

        if (summary.status === "fulfilled") {
          const s = summary.value;
          nextHighlights.push(
            `Total Value: ${formatInrCompact(s.totalValue)} (${s.isIllustrative ? "Illustrative/Paper" : "Paper"})`,
          );
          nextHighlights.push(
            `Paper Cash: ${formatInrCompact(s.cashAvailable)} · Holdings: ${s.holdings.length}`,
          );
          setDynamicSummary(
            `Paper portfolio at ${formatInrCompact(s.totalValue)} with ${s.holdings.length} holdings and ${s.goals.length} goals.`,
          );
        }

        if (risk.status === "fulfilled") {
          const breaches = risk.value.breaches.length;
          nextHighlights.push(
            breaches > 0
              ? `Risk Guardrails: ${breaches} breach(es) detected`
              : "Risk Guardrails: All deterministic checks clear",
          );
          if (pathname === "/risk" && breaches > 0) {
            setDynamicExpression("surprised");
          } else {
            setDynamicExpression(null);
          }
        }

        if (market.status === "fulfilled" && market.value) {
          nextHighlights.push(
            `Tracked Instruments: ${market.value.items.length}`,
          );
        }

        setHighlights(nextHighlights);
      } catch {
        // Keep graceful defaults when backend is unreachable
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [pathname, tick, authStatus, backendStatus]);

  const value = useMemo<FinancialContextValue>(() => {
    const def = ROUTE_DEFAULTS[pathname] ?? {
      pageTitle: "Finora",
      questions: ["Summarize my current paper portfolio"],
      expression: "happy" as RobotExpression,
      fallbackSummary: "Finora AI-powered multi-asset wealth workspace.",
    };

    return {
      pageContext: {
        route: pathname,
        pageTitle: def.pageTitle,
        summary: dynamicSummary ?? def.fallbackSummary,
        highlights,
        suggestedQuestions: def.questions,
        recommendedExpression: dynamicExpression ?? def.expression,
      },
      refreshContext,
    };
  }, [pathname, dynamicSummary, highlights, dynamicExpression, refreshContext]);

  return (
    <FinancialContext.Provider value={value}>
      {children}
    </FinancialContext.Provider>
  );
}

export function useFinancialContext(): FinancialContextValue {
  const ctx = useContext(FinancialContext);
  if (!ctx) {
    throw new Error(
      "useFinancialContext must be used within a FinancialContextProvider",
    );
  }
  return ctx;
}
