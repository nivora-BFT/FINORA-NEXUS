import {
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// 1. Investors / User Profiles (minimal MVP structure for multi-user isolation)
export const investors = pgTable(
  "investors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    firebaseUid: varchar("firebase_uid", { length: 128 }),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    passwordHash: text("password_hash"),
    role: varchar("role", { length: 24 }).notNull().default("investor"),
    riskProfile: varchar("risk_profile", { length: 32 }).notNull().default("moderate"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("investors_email_uidx").on(table.email),
    uniqueIndex("investors_firebase_uid_uidx").on(table.firebaseUid),
  ],
);

// 2. Portfolios
export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    status: varchar("status", { length: 24 }).notNull().default("paper_only"),
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("portfolios_investor_idx").on(table.investorId),
    uniqueIndex("portfolios_investor_name_uidx").on(table.investorId, table.name),
  ],
);

// 3. Cash Balances
export const cashBalances = pgTable(
  "cash_balances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    availableAmount: numeric("available_amount", { precision: 18, scale: 4 })
      .notNull()
      .default("0.0000"),
    reservedAmount: numeric("reserved_amount", { precision: 18, scale: 4 })
      .notNull()
      .default("0.0000"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("cash_balances_portfolio_currency_uidx").on(table.portfolioId, table.currency),
  ],
);

// 4. Asset & Instrument Catalogue
export const instruments = pgTable(
  "instruments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    symbol: varchar("symbol", { length: 40 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    assetClass: varchar("asset_class", { length: 32 }).notNull(),
    exchange: varchar("exchange", { length: 24 }).notNull().default("PAPER"),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    referencePrice: numeric("reference_price", { precision: 18, scale: 4 }).notNull(),
    priceSource: varchar("price_source", { length: 40 }).notNull().default("illustrative_seed"),
    amfiSchemeCode: varchar("amfi_scheme_code", { length: 20 }),
    isActive: boolean("is_active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("instruments_symbol_uidx").on(table.symbol),
    index("instruments_asset_class_idx").on(table.assetClass),
    index("instruments_amfi_scheme_idx").on(table.amfiSchemeCode),
  ],
);

// 5. Portfolio Holdings (derived/maintained via ledger transactions)
export const portfolioHoldings = pgTable(
  "portfolio_holdings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 18, scale: 6 }).notNull().default("0.000000"),
    avgCostPrice: numeric("avg_cost_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("holdings_portfolio_instrument_uidx").on(table.portfolioId, table.instrumentId),
    index("holdings_portfolio_idx").on(table.portfolioId),
  ],
);

// 6. Financial Goals
export const financialGoals = pgTable(
  "financial_goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 140 }).notNull(),
    icon: varchar("icon", { length: 16 }).notNull().default("🎯"),
    targetAmount: numeric("target_amount", { precision: 18, scale: 2 }).notNull(),
    currentAmount: numeric("current_amount", { precision: 18, scale: 2 }).notNull().default("0.00"),
    targetDate: date("target_date").notNull(),
    priority: varchar("priority", { length: 16 }).notNull().default("medium"),
    monthlyContribution: numeric("monthly_contribution", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    notes: text("notes"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("goals_portfolio_idx").on(table.portfolioId)],
);

// 7. Paper Orders
export const paperOrders = pgTable(
  "paper_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    side: varchar("side", { length: 8 }).notNull(), // BUY | SELL
    orderType: varchar("order_type", { length: 16 }).notNull().default("MARKET"), // MARKET | LIMIT
    quantity: numeric("quantity", { precision: 18, scale: 6 }).notNull(),
    limitPrice: numeric("limit_price", { precision: 18, scale: 4 }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    status: varchar("status", { length: 24 }).notNull().default("PENDING"), // PENDING | FILLED | CANCELLED | REJECTED
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    placedAt: timestamp("placed_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("paper_orders_portfolio_placed_idx").on(table.portfolioId, table.placedAt),
    uniqueIndex("paper_orders_portfolio_idempotency_uidx").on(
      table.portfolioId,
      table.idempotencyKey,
    ),
  ],
);

// 8. Paper Transactions / Fills (immutable financial ledger)
export const paperTransactions = pgTable(
  "paper_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id").references(() => paperOrders.id, { onDelete: "restrict" }),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    side: varchar("side", { length: 8 }).notNull(), // BUY | SELL
    quantity: numeric("quantity", { precision: 18, scale: 6 }).notNull(),
    fillPrice: numeric("fill_price", { precision: 18, scale: 4 }).notNull(),
    grossAmount: numeric("gross_amount", { precision: 18, scale: 4 }).notNull(),
    fees: numeric("fees", { precision: 18, scale: 4 }).notNull().default("0.0000"),
    netAmount: numeric("net_amount", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    executedAt: timestamp("executed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("paper_tx_portfolio_executed_idx").on(table.portfolioId, table.executedAt),
    index("paper_tx_order_idx").on(table.orderId),
  ],
);

// 9. Portfolio Activity & Audit Records
export const portfolioActivity = pgTable(
  "portfolio_activity",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "restrict" }),
    activityType: varchar("activity_type", { length: 40 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull(),
    metadata: jsonb("metadata"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("activity_portfolio_created_idx").on(table.portfolioId, table.createdAt),
    uniqueIndex("activity_portfolio_idempotency_uidx").on(
      table.portfolioId,
      table.idempotencyKey,
    ),
  ],
);

// ── Phase 2C: Market Data Foundation Tables ──

// 10. Market Data Providers
export const marketDataProviders = pgTable(
  "market_data_providers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 140 }).notNull(),
    baseUrl: text("base_url").notNull(),
    dataType: varchar("data_type", { length: 32 }).notNull(), // DAILY_NAV | EOD_CLOSE
    updateFrequency: varchar("update_frequency", { length: 32 }).notNull(),
    commercialPermitted: boolean("commercial_permitted").notNull().default(false),
    licenseNotes: text("license_notes").notNull(),
    isEnabled: boolean("is_enabled").notNull().default(true),
    delayClassification: varchar("delay_classification", { length: 32 })
      .notNull()
      .default("UNSPECIFIED"),
    attributionText: text("attribution_text"),
    lastHealthStatus: varchar("last_health_status", { length: 24 })
      .notNull()
      .default("UNKNOWN"),
    lastHealthCheckedAt: timestamp("last_health_checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("providers_code_uidx").on(table.code)],
);

// 11. Instrument Price History (append-only verified market observations)
export const instrumentPriceHistory = pgTable(
  "instrument_price_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => marketDataProviders.id, { onDelete: "restrict" }),
    priceDate: date("price_date").notNull(),
    price: numeric("price", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    priceType: varchar("price_type", { length: 24 }).notNull(), // DAILY_NAV | EOD_CLOSE | INDEX_CLOSE
    dataStatus: varchar("data_status", { length: 24 }).notNull().default("verified"),
    sourceReference: text("source_reference").notNull(),
    sourceTimestamp: timestamp("source_timestamp", { withTimezone: true }),
    receivedTimestamp: timestamp("received_timestamp", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("price_history_inst_prov_date_type_uidx").on(
      table.instrumentId,
      table.providerId,
      table.priceDate,
      table.priceType,
    ),
    index("price_history_inst_date_idx").on(table.instrumentId, table.priceDate),
  ],
);

// 12. Ingestion Jobs & Execution Status
export const ingestionJobs = pgTable(
  "ingestion_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => marketDataProviders.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 24 }).notNull(), // RUNNING | SUCCESS | PARTIAL_SUCCESS | FAILED
    totalRows: numeric("total_rows", { precision: 12, scale: 0 }).notNull().default("0"),
    matchedCount: numeric("matched_count", { precision: 12, scale: 0 }).notNull().default("0"),
    insertedCount: numeric("inserted_count", { precision: 12, scale: 0 }).notNull().default("0"),
    duplicateCount: numeric("duplicate_count", { precision: 12, scale: 0 }).notNull().default("0"),
    invalidCount: numeric("invalid_count", { precision: 12, scale: 0 }).notNull().default("0"),
    unmatchedCount: numeric("unmatched_count", { precision: 12, scale: 0 }).notNull().default("0"),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [index("ingestion_jobs_provider_started_idx").on(table.providerId, table.startedAt)],
);

// 13. Data Quality & Validation Events
export const dataQualityEvents = pgTable(
  "data_quality_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => ingestionJobs.id, { onDelete: "restrict" }),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => marketDataProviders.id, { onDelete: "restrict" }),
    severity: varchar("severity", { length: 16 }).notNull(), // INFO | WARN | ERROR
    eventType: varchar("event_type", { length: 48 }).notNull(),
    rawIdentifier: varchar("raw_identifier", { length: 120 }),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("dq_events_job_idx").on(table.jobId)],
);

// 14. Portfolio Valuation Snapshots
export const portfolioValuationSnapshots = pgTable(
  "portfolio_valuation_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    snapshotDate: date("snapshot_date").notNull(),
    holdingsValue: numeric("holdings_value", { precision: 18, scale: 4 }).notNull(),
    cashValue: numeric("cash_value", { precision: 18, scale: 4 }).notNull(),
    totalValue: numeric("total_value", { precision: 18, scale: 4 }).notNull(),
    valuationBasis: varchar("valuation_basis", { length: 32 }).notNull(), // VERIFIED_MARKET_DATA | REFERENCE_ONLY
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("snapshots_portfolio_date_uidx").on(table.portfolioId, table.snapshotDate),
  ],
);

// ── Phase 2D: AMFI Scheme Catalog & Local AI Conversations ──

// 15. AMFI Scheme Catalog (for personal/local scheme search & explicit mapping)
export const amfiSchemes = pgTable(
  "amfi_schemes",
  {
    schemeCode: varchar("scheme_code", { length: 20 }).primaryKey(),
    schemeName: text("scheme_name").notNull(),
    isinGrowth: varchar("isin_growth", { length: 24 }),
    lastNav: numeric("last_nav", { precision: 18, scale: 4 }).notNull(),
    lastNavDate: date("last_nav_date").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("amfi_schemes_name_idx").on(table.schemeName)],
);

// 16. AI Conversations
export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 160 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_conv_portfolio_idx").on(table.portfolioId)],
);

// 17. AI Messages
export const aiMessages = pgTable(
  "ai_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 16 }).notNull(), // user | assistant
    content: text("content").notNull(),
    provider: varchar("provider", { length: 32 }),
    model: varchar("model", { length: 64 }),
    dataSources: jsonb("data_sources"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_msg_conv_created_idx").on(table.conversationId, table.createdAt)],
);

// ── Phase 3: Investor Intelligence & Onboarding ──

// 18. Investor Profiles (extended financial profile, tolerance, capacity & consents)
export const investorProfiles = pgTable(
  "investor_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "restrict" }),
    residencyCountry: varchar("residency_country", { length: 64 }).notNull().default("India"),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    monthlyIncomeInr: numeric("monthly_income_inr", { precision: 18, scale: 2 }),
    monthlyExpensesInr: numeric("monthly_expenses_inr", { precision: 18, scale: 2 }),
    monthlySavingsInr: numeric("monthly_savings_inr", { precision: 18, scale: 2 }),
    totalAssetsInr: numeric("total_assets_inr", { precision: 18, scale: 2 }),
    totalLiabilitiesInr: numeric("total_liabilities_inr", { precision: 18, scale: 2 }),
    dependantsCount: numeric("dependants_count", { precision: 4, scale: 0 }),
    experienceLevel: varchar("experience_level", { length: 24 }),
    horizonYears: numeric("horizon_years", { precision: 4, scale: 0 }),
    emergencyMonthsRequired: numeric("emergency_months_required", { precision: 4, scale: 0 }),
    riskToleranceScore: numeric("risk_tolerance_score", { precision: 5, scale: 0 }),
    excludedAssetClasses: jsonb("excluded_asset_classes").$type<string[]>().notNull().default([]),
    preferredAssetClasses: jsonb("preferred_asset_classes").$type<string[]>().notNull().default([]),
    notes: text("notes"),
    consentDataProcessing: boolean("consent_data_processing").notNull().default(false),
    consentDisclaimerAck: boolean("consent_disclaimer_ack").notNull().default(false),
    consentTimestamp: timestamp("consent_timestamp", { withTimezone: true }),
    onboardingStep: numeric("onboarding_step", { precision: 2, scale: 0 }).notNull().default("1"),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("investor_profiles_investor_uidx").on(table.investorId)],
);

// 19. Investor Profile Audit Log
export const investorProfileAudits = pgTable(
  "investor_profile_audits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "restrict" }),
    changeSummary: text("change_summary").notNull(),
    changedFields: jsonb("changed_fields").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("profile_audits_investor_created_idx").on(table.investorId, table.createdAt)],
);

// ── Phase 4: Portfolio Strategy Proposals ──

export const strategyProposals = pgTable(
  "strategy_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    modelType: varchar("model_type", { length: 32 }).notNull(),
    title: varchar("title", { length: 140 }).notNull(),
    weights: jsonb("weights")
      .$type<{ assetClass: string; weightPct: number }[]>()
      .notNull(),
    assumptions: jsonb("assumptions").$type<string[]>().notNull().default([]),
    status: varchar("status", { length: 24 }).notNull().default("PROPOSED"), // PROPOSED | APPROVED
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("strategy_proposals_portfolio_idx").on(table.portfolioId)],
);

// ── Phase 5: Advanced Risk Limits & Snapshots ──

export const riskLimits = pgTable(
  "risk_limits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    maxSingleHoldingPct: numeric("max_single_holding_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("35.00"),
    minCashPct: numeric("min_cash_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("5.00"),
    maxEquityPct: numeric("max_equity_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("75.00"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("risk_limits_portfolio_uidx").on(table.portfolioId)],
);

export const riskSnapshots = pgTable(
  "risk_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    largestHoldingPct: numeric("largest_holding_pct", { precision: 6, scale: 2 }).notNull(),
    top3Pct: numeric("top3_pct", { precision: 6, scale: 2 }).notNull(),
    cashPct: numeric("cash_pct", { precision: 6, scale: 2 }).notNull(),
    hhiScore: numeric("hhi_score", { precision: 8, scale: 2 }).notNull(),
    breaches: jsonb("breaches").$type<string[]>().notNull().default([]),
    staleInstrumentCount: numeric("stale_instrument_count", { precision: 6, scale: 0 })
      .notNull()
      .default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("risk_snapshots_portfolio_created_idx").on(table.portfolioId, table.createdAt)],
);

// ── Phase 6: Autonomous Paper Wealth Agent (Mandates & Proposals) ──

export const agentMandates = pgTable(
  "agent_mandates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    isPaused: boolean("is_paused").notNull().default(false),
    requireApproval: boolean("require_approval").notNull().default(true),
    maxSingleTradeInr: numeric("max_single_trade_inr", { precision: 18, scale: 2 })
      .notNull()
      .default("50000.00"),
    minCashReserveInr: numeric("min_cash_reserve_inr", { precision: 18, scale: 2 })
      .notNull()
      .default("50000.00"),
    driftThresholdPct: numeric("drift_threshold_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("5.00"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("agent_mandates_portfolio_uidx").on(table.portfolioId)],
);

export const agentProposals = pgTable(
  "agent_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 24 }).notNull().default("PENDING_APPROVAL"), // PENDING_APPROVAL | APPROVED | EXECUTING | EXECUTED | REJECTED | CANCELLED | EXPIRED | FAILED | BLOCKED
    proposedOrders: jsonb("proposed_orders")
      .$type<
        {
          instrumentId: string;
          symbol: string;
          side: "BUY" | "SELL";
          quantity: number;
          estimatedValueInr: number;
          reason: string;
        }[]
      >()
      .notNull()
      .default([]),
    policyChecks: jsonb("policy_checks")
      .$type<{ rule: string; passed: boolean; detail: string }[]>()
      .notNull()
      .default([]),
    explanation: text("explanation").notNull(),
    reconciliationSummary: text("reconciliation_summary"),
    metadata: jsonb("metadata")
      .$type<{
        expiresAt?: string;
        approvedAt?: string | null;
        executedAt?: string | null;
        rejectionReason?: string | null;
        cancellationReason?: string | null;
        cashRequiredInr?: number;
        riskImpact?: string;
        goalImpact?: string | null;
        provenanceSummary?: string;
        assumptions?: string[];
        lifecycleHistory?: { status: string; at: string; note?: string }[];
      }>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("agent_proposals_portfolio_created_idx").on(table.portfolioId, table.createdAt)],
);

// ── Phase 7: Security, Sessions & Audit Logging ──

export const instrumentTokenMappings = pgTable(
  "instrument_token_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    providerCode: varchar("provider_code", { length: 32 }).notNull(),
    providerToken: varchar("provider_token", { length: 80 }).notNull(),
    exchangeSegment: varchar("exchange_segment", { length: 24 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("token_map_inst_prov_uidx").on(table.instrumentId, table.providerCode),
  ],
);

export const instrumentCandles = pgTable(
  "instrument_candles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instruments.id, { onDelete: "restrict" }),
    providerCode: varchar("provider_code", { length: 32 }).notNull(),
    interval: varchar("interval", { length: 16 }).notNull(), // 1m | 1d
    candleTime: timestamp("candle_time", { withTimezone: true }).notNull(),
    open: numeric("open", { precision: 18, scale: 4 }).notNull(),
    high: numeric("high", { precision: 18, scale: 4 }).notNull(),
    low: numeric("low", { precision: 18, scale: 4 }).notNull(),
    close: numeric("close", { precision: 18, scale: 4 }).notNull(),
    volume: numeric("volume", { precision: 18, scale: 0 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("candles_inst_prov_int_time_uidx").on(
      table.instrumentId,
      table.providerCode,
      table.interval,
      table.candleTime,
    ),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => investors.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    csrfToken: varchar("csrf_token", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("auth_sessions_token_hash_uidx").on(table.tokenHash),
    index("auth_sessions_investor_idx").on(table.investorId),
  ],
);

export const securityAuditLogs = pgTable(
  "security_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id").references(() => investors.id, { onDelete: "set null" }),
    eventType: varchar("event_type", { length: 48 }).notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    detail: text("detail").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sec_audit_investor_created_idx").on(table.investorId, table.createdAt)],
);

// ── Stage MF-1: Six-Part Data Entitlement Records ──

export const dataEntitlementRecords = pgTable(
  "data_entitlement_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerId: uuid("provider_id").references(() => marketDataProviders.id, {
      onDelete: "restrict",
    }),
    providerCode: varchar("provider_code", { length: 32 }).notNull(),
    instrumentScope: varchar("instrument_scope", { length: 48 }).notNull().default("*"),
    usageCategory: varchar("usage_category", { length: 48 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("UNKNOWN"), // ALLOWED | DENIED | UNKNOWN
    termsReference: text("terms_reference").notNull(),
    restrictionReason: text("restriction_reason").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("entitlements_prov_scope_cat_uidx").on(
      table.providerCode,
      table.instrumentScope,
      table.usageCategory,
    ),
    index("entitlements_provider_code_idx").on(table.providerCode),
  ],
);
