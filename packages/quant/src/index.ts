export {
  cagr,
  absoluteReturn,
  unrealizedPnl,
  sipFutureValue,
  timeWeightedReturn,
  moneyWeightedReturnXirr,
  annualizedVolatility,
  maxDrawdown,
} from "./returns.js";
export type { CashFlowPoint } from "./returns.js";
export { allocationDrift, computeAllocation } from "./allocation.js";
export type { AllocationWeight } from "./allocation.js";
export { computeRiskCapacity } from "./riskCapacity.js";
export type { RiskCapacityInput, RiskCapacityResult } from "./riskCapacity.js";
export {
  inflationAdjustedTarget,
  computeGoalPlan,
  buildPortfolioArchitectModels,
} from "./strategy.js";
export type {
  GoalScenarioResult,
  GoalPlanResult,
  StrategyAllocationModel,
} from "./strategy.js";
export {
  computeLiquidityBreakdown,
  runDeterministicStressTests,
} from "./riskEngine.js";
export type { RiskHoldingInput, StressScenarioResult } from "./riskEngine.js";
