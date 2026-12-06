import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  Instrument,
  OrderSide,
  OrderType,
  PaperOrder,
  PaperTransaction,
  PortfolioSummary,
} from "@finora/shared";
import {
  fetchInstruments,
  fetchOrders,
  fetchPortfolioSummary,
  fetchTransactions,
  formatInrExact,
  placePaperOrder,
  simulatePaperCash,
} from "../lib/api";

export function PaperTradingPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [transactions, setTransactions] = useState<PaperTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Order form state
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<string>("");
  const [side, setSide] = useState<OrderSide>("BUY");
  const [orderType, setOrderType] = useState<OrderType>("MARKET");
  const [quantityInput, setQuantityInput] = useState<string>("1");
  const [limitPriceInput, setLimitPriceInput] = useState<string>("");

  // Confirmation & submission state
  const [confirming, setConfirming] = useState(false);
  const [pendingKey, setPendingKey] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [cashAmountInput, setCashAmountInput] = useState("10000");
  const [cashBusy, setCashBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, insts, ords, txs] = await Promise.all([
        fetchPortfolioSummary(),
        fetchInstruments(),
        fetchOrders(),
        fetchTransactions(),
      ]);
      setPortfolio(sum);
      setInstruments(insts);
      setOrders(ords);
      setTransactions(txs);
      if (insts.length > 0 && !selectedInstrumentId) {
        setSelectedInstrumentId(insts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load paper trading data");
    } finally {
      setLoading(false);
    }
  }, [selectedInstrumentId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedInstrument = useMemo(
    () => instruments.find((i) => i.id === selectedInstrumentId) ?? null,
    [instruments, selectedInstrumentId],
  );

  const currentHolding = useMemo(
    () =>
      portfolio?.holdings.find((h) => h.instrumentId === selectedInstrumentId) ?? null,
    [portfolio, selectedInstrumentId],
  );

  const parsedQty = Number(quantityInput);
  const parsedLimit = Number(limitPriceInput);
  const effectivePrice =
    orderType === "LIMIT" && limitPriceInput.trim() !== ""
      ? parsedLimit
      : selectedInstrument?.referencePrice ?? null;

  const estimatedValue =
    effectivePrice !== null &&
    Number.isFinite(parsedQty) &&
    parsedQty > 0 &&
    Number.isFinite(effectivePrice)
      ? parsedQty * effectivePrice
      : 0;

  const sellableQty = currentHolding?.quantity ?? 0;
  const availableCash = portfolio?.cashAvailable ?? 0;

  const validationError = useMemo(() => {
    if (!selectedInstrument) return "Select an instrument.";
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return "Quantity must be greater than 0.";
    }
    if (orderType === "MARKET" && selectedInstrument.referencePrice === null) {
      return "Market reference price is restricted or unavailable for this instrument.";
    }
    if (orderType === "LIMIT" && (!Number.isFinite(parsedLimit) || parsedLimit <= 0)) {
      return "Limit price must be greater than 0.";
    }
    if (side === "BUY" && estimatedValue > availableCash) {
      return `Insufficient paper cash (available ${formatInrExact(availableCash)}).`;
    }
    if (side === "SELL" && parsedQty > sellableQty) {
      return `Insufficient holdings to sell (sellable: ${sellableQty}).`;
    }
    return null;
  }, [
    selectedInstrument,
    parsedQty,
    orderType,
    parsedLimit,
    side,
    estimatedValue,
    availableCash,
    sellableQty,
  ]);

  const handleReviewOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (validationError) {
      setFeedback({ type: "error", message: validationError });
      return;
    }
    setPendingKey(crypto.randomUUID());
    setConfirming(true);
  };

  const handleCashSim = async (type: "DEPOSIT" | "WITHDRAWAL") => {
    const amt = Number(cashAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFeedback({ type: "error", message: "Enter a positive paper cash amount." });
      return;
    }
    setCashBusy(true);
    setFeedback(null);
    try {
      await simulatePaperCash({ type, amount: amt });
      setFeedback({
        type: "success",
        message: `Simulated paper ${type.toLowerCase()} of ${formatInrExact(amt)} recorded.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Cash simulation failed",
      });
    } finally {
      setCashBusy(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!selectedInstrument || submitting || validationError) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await placePaperOrder({
        portfolioId: portfolio?.portfolioId,
        instrumentId: selectedInstrument.id,
        side,
        orderType,
        quantity: parsedQty,
        limitPrice: orderType === "LIMIT" ? parsedLimit : undefined,
        idempotencyKey: pendingKey,
      });

      setConfirming(false);
      setFeedback({
        type: "success",
        message: result.deduplicated
          ? `Order already recorded (idempotent replay prevented duplicate execution).`
          : `Simulated ${result.order.side} filled: ${result.order.quantity} ${result.order.symbol} @ ${formatInrExact(result.transaction.fillPrice)}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Order failed",
      });
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-14 rounded-2xl border border-[#00C9F5]/15 bg-[#0B1F52]/55" />
        <div className="h-80 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60" />
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Paper Trading
        </p>
        <p className="text-xs mt-1 mb-4" style={{ color: "var(--text-muted)" }}>
          {error}
        </p>
        <button onClick={() => void loadAll()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Prominent simulation banner */}
      <div className="rounded-2xl border border-[#F5B928]/35 bg-[#F5B928]/10 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold tracking-wide text-[#FFD86B] uppercase">
            PAPER TRADING — SIMULATED EXECUTION ONLY
          </p>
          <p className="text-[11px] text-[#D4E4FF] mt-0.5">
            Orders execute atomically against your local PostgreSQL paper cash and reference prices. No real money or exchange orders are placed.
          </p>
        </div>
        <div className="sm:text-right flex-shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-[#FFD86B]/90 font-semibold">
            Available Paper Cash
          </p>
          <p className="text-base font-extrabold text-[#FFD86B] tabular-nums">
            {formatInrExact(availableCash)}
          </p>
          <div className="flex items-center gap-1.5 mt-1.5 sm:justify-end">
            <input
              type="number"
              min="1"
              step="any"
              aria-label="Simulated cash amount"
              value={cashAmountInput}
              onChange={(e) => setCashAmountInput(e.target.value)}
              className="w-24 rounded-lg border px-2 py-1 text-[11px] outline-none focus:border-[#00C9F5] tabular-nums"
              style={inputStyle}
            />
            <button
              type="button"
              disabled={cashBusy}
              onClick={() => void handleCashSim("DEPOSIT")}
              className="btn-secondary text-[10px] px-2 py-1 disabled:opacity-50"
            >
              +Deposit
            </button>
            <button
              type="button"
              disabled={cashBusy}
              onClick={() => void handleCashSim("WITHDRAWAL")}
              className="btn-secondary text-[10px] px-2 py-1 disabled:opacity-50"
            >
              -Withdraw
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
              : "border-rose-400/35 bg-rose-500/12 text-rose-200"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Order Ticket */}
        <div className="lg:col-span-2 min-w-0 glass-card p-6">
          <h2 className="text-sm font-bold mb-4" style={{ color: "var(--text-primary)" }}>
            Simulated Order Ticket
          </h2>

          <form onSubmit={handleReviewOrder} className="space-y-4">
            {/* Side */}
            <div className="grid grid-cols-2 gap-2">
              {(["BUY", "SELL"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSide(s);
                    setConfirming(false);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    side === s
                      ? s === "BUY"
                        ? "bg-emerald-500/85 text-white border-emerald-400 shadow-sm"
                        : "bg-rose-500/85 text-white border-rose-400 shadow-sm"
                      : "hover:border-[#00C9F5]/40"
                  }`}
                  style={
                    side === s
                      ? undefined
                      : {
                          background: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }
                  }
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Instrument */}
            <div>
              <label
                htmlFor="instrument-select"
                className="block text-[11px] font-semibold mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Instrument
              </label>
              <select
                id="instrument-select"
                value={selectedInstrumentId}
                onChange={(e) => {
                  setSelectedInstrumentId(e.target.value);
                  setConfirming(false);
                }}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                style={inputStyle}
              >
                {instruments.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.symbol} — {inst.name} (
                    {inst.referencePrice !== null
                      ? formatInrExact(inst.referencePrice)
                      : inst.valuationStatus === "RESTRICTED"
                        ? "Restricted"
                        : "Unavailable"}
                    )
                  </option>
                ))}
              </select>
              {selectedInstrument && (
                <p className="text-[10px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
                  Reference Price:{" "}
                  {selectedInstrument.referencePrice !== null
                    ? formatInrExact(selectedInstrument.referencePrice)
                    : selectedInstrument.valuationStatus === "RESTRICTED"
                      ? "Restricted in Public Mode"
                      : "Unavailable"}{" "}
                  · Source:{" "}
                  <span className="font-mono">{selectedInstrument.priceSource}</span> · Held:{" "}
                  <span className="font-semibold text-[#8DEEFF]">{sellableQty}</span> units
                </p>
              )}
            </div>

            {/* Order Type & Quantity */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="order-type"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Order Type
                </label>
                <select
                  id="order-type"
                  value={orderType}
                  onChange={(e) => {
                    setOrderType(e.target.value as OrderType);
                    setConfirming(false);
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value="MARKET">MARKET (Ref Price)</option>
                  <option value="LIMIT">LIMIT</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="order-qty"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Quantity
                </label>
                <input
                  id="order-qty"
                  type="number"
                  min="0.0001"
                  step="any"
                  value={quantityInput}
                  onChange={(e) => {
                    setQuantityInput(e.target.value);
                    setConfirming(false);
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>

            {orderType === "LIMIT" && (
              <div>
                <label
                  htmlFor="limit-price"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Limit Price (INR)
                </label>
                <input
                  id="limit-price"
                  type="number"
                  min="0.01"
                  step="any"
                  value={limitPriceInput}
                  onChange={(e) => {
                    setLimitPriceInput(e.target.value);
                    setConfirming(false);
                  }}
                  placeholder={
                    selectedInstrument?.referencePrice !== null &&
                    selectedInstrument?.referencePrice !== undefined
                      ? selectedInstrument.referencePrice.toString()
                      : "Enter limit price"
                  }
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            )}

            {/* Estimate box */}
            <div
              className="rounded-xl border p-3 space-y-1 text-xs"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex justify-between gap-2">
                <span style={{ color: "var(--text-muted)" }}>Estimated Order Value</span>
                <span className="font-bold tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {formatInrExact(estimatedValue)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[11px]">
                <span style={{ color: "var(--text-muted)" }}>Paper Cash Available</span>
                <span className="font-semibold tabular-nums text-[#FFD86B]">
                  {formatInrExact(availableCash)}
                </span>
              </div>
            </div>

            {validationError && (
              <p className="text-[11px] font-medium text-rose-400">
                {validationError}
              </p>
            )}

            {!confirming ? (
              <button
                type="submit"
                disabled={Boolean(validationError) || submitting}
                className="w-full btn-primary text-xs py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Review Simulated {side} Order
              </button>
            ) : (
              <div className="rounded-xl border border-[#00C9F5]/40 bg-[#00C9F5]/10 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#8DEEFF] tabular-nums">
                  Confirm Simulated {side}: {parsedQty} {selectedInstrument?.symbol} @{" "}
                  {effectivePrice !== null ? formatInrExact(effectivePrice) : "Unavailable"} (
                  {formatInrExact(estimatedValue)})
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmSubmit()}
                    className="flex-1 btn-primary text-xs py-2 disabled:opacity-50"
                  >
                    {submitting ? "Executing..." : "Confirm Paper Order"}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirming(false)}
                    className="btn-secondary text-xs py-2"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Orders & Fills */}
        <div className="lg:col-span-3 min-w-0 space-y-6">
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Paper Orders
              </h2>
              <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {orders.length} total
              </span>
            </div>
            {orders.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
                No paper orders placed yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className="border-b text-left text-[10px] uppercase tracking-wider"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <th className="py-2 pr-3">Symbol</th>
                      <th className="py-2 pr-3">Side</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Placed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 10).map((ord) => (
                      <tr
                        key={ord.id}
                        className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                          {ord.symbol}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              ord.side === "BUY"
                                ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                                : "bg-rose-500/15 text-rose-300 border-rose-400/35"
                            }`}
                          >
                            {ord.side}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3" style={{ color: "var(--text-muted)" }}>
                          {ord.orderType}
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{ord.quantity}</td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-[#00C9F5]/30 bg-[#00C9F5]/12 text-[#8DEEFF]">
                            {ord.status}
                          </span>
                        </td>
                        <td
                          className="py-2.5 text-[11px] tabular-nums whitespace-nowrap"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {new Date(ord.placedAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Recent Fills
              </h2>
              <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {transactions.length} fills
              </span>
            </div>
            {transactions.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
                No fills recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className="border-b text-left text-[10px] uppercase tracking-wider"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <th className="py-2 pr-3">Symbol</th>
                      <th className="py-2 pr-3">Side</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Fill Price</th>
                      <th className="py-2">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.slice(0, 8).map((tx) => (
                      <tr
                        key={tx.id}
                        className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                          {tx.symbol}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              tx.side === "BUY"
                                ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                                : "bg-rose-500/15 text-rose-300 border-rose-400/35"
                            }`}
                          >
                            {tx.side}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{tx.quantity}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                          {formatInrExact(tx.fillPrice)}
                        </td>
                        <td
                          className="py-2.5 font-semibold tabular-nums whitespace-nowrap"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {formatInrExact(tx.netAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
