import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";
import { FinancialGoals } from "../components/FinancialGoals";
import { AIWealthAgent } from "../components/AIWealthAgent";
import { PortfolioChart } from "../components/PortfolioChart";
import { HoldingsTable } from "../components/HoldingsTable";
import { ActivityFeed } from "../components/ActivityFeed";

export function Dashboard() {
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[1.5px] text-finora-blue uppercase">
            Wealth Dashboard
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-gray-900 mt-1">
            Good evening, Nivas
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Here's your wealth overview — all figures are{" "}
            <span className="font-semibold text-amber-600">illustrative</span>.
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary text-xs">Export Report</button>
          <button className="btn-primary text-xs">+ Add Investment</button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Portfolio"
          value="₹28.48L"
          change="↑ ₹3.48L (13.9%)"
          changeType="positive"
          icon="💰"
          iconBg="#dbeafe"
          iconColor="#3b82f6"
        />
        <StatCard
          label="Day Change"
          value="₹12,350"
          change="↑ 0.44% today"
          changeType="positive"
          icon="📈"
          iconBg="#d1fae5"
          iconColor="#10b981"
        />
        <StatCard
          label="XIRR"
          value="14.2%"
          change="vs 12.1% Nifty 50"
          changeType="positive"
          icon="⚡"
          iconBg="#ede9fe"
          iconColor="#8b5cf6"
        />
        <StatCard
          label="Risk Score"
          value="62/100"
          change="Moderate risk"
          changeType="neutral"
          icon="🛡️"
          iconBg="#fef3c7"
          iconColor="#f59e0b"
        />
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left column — 3/5 */}
        <div className="lg:col-span-3 space-y-6">
          <PortfolioChart />
          <HoldingsTable />
        </div>

        {/* Right column — 2/5 */}
        <div className="lg:col-span-2 space-y-6">
          <AssetAllocation />
          <FinancialGoals />
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityFeed />
        <AIWealthAgent />
      </div>

      {/* Footer disclaimer */}
      <div className="text-center py-4 border-t border-gray-200">
        <p className="text-[10px] text-gray-400">
          ⚠️ All data shown is illustrative and for UI development purposes only.
          Not connected to real market data, brokerage accounts, or AI services.
          Finora does not provide financial advice.
        </p>
      </div>
    </div>
  );
}
