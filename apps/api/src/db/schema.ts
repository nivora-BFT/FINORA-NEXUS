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
    fullName: varchar("full_name", { length: 160 }).notNull(),
    riskProfile: varchar("risk_profile", { length: 32 }).notNull().default("moderate"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("investors_email_uidx").on(table.email)],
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
    isActive: boolean("is_active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("instruments_symbol_uidx").on(table.symbol),
    index("instruments_asset_class_idx").on(table.assetClass),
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
    isIllustrative: boolean("is_illustrative").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("activity_portfolio_created_idx").on(table.portfolioId, table.createdAt)],
);
