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
      : selectedInstrument?.referencePrice ?? 0;

  const estimatedValue =
    Number.isFinite(parsedQty) && parsedQty > 0 && Number.isFinite(effectivePrice)
      ? parsedQty * effectivePrice
      : 0;

  const sellableQty = currentHolding?.quantity ?? 0;
  const availableCash = portfolio?.cashAvailable ?? 0;

  const validationError = useMemo(() => {
    if (!selectedInstrument) return "Select an instrument.";
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return "Quantity must be greater than 0.";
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
        <div className="h-14 rounded-2xl bg-gray-200/70" />
        <div className="h-80 rounded-2xl bg-gray-200/70" />
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Paper Trading</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void loadAll()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Prominent simulation banner */}
      <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold tracking-wide text-amber-900 uppercase">
            PAPER TRADING — SIMULATED EXECUTION ONLY
          </p>
          <p className="text-[11px] text-amber-800 mt-0.5">
            Orders execute atomically against your local PostgreSQL paper cash and reference prices. No real money or exchange orders are placed.
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">
            Available Paper Cash
          </p>
          <p className="text-base font-extrabold text-amber-950">
            {formatInrExact(availableCash)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Order Ticket */}
        <div className="lg:col-span-2 glass-card p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-4">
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
                        ? "bg-finora-emerald text-white border-finora-emerald"
                        : "bg-red-500 text-white border-red-500"
                      : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Instrument */}
            <div>
              <label
                htmlFor="instrument-select"
                className="block text-[11px] font-semibold text-gray-600 mb-1"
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
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
              >
                {instruments.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.symbol} — {inst.name} ({formatInrExact(inst.referencePrice)})
                  </option>
                ))}
              </select>
              {selectedInstrument && (
                <p className="text-[10px] text-gray-500 mt-1">
                  Reference Price: {formatInrExact(selectedInstrument.referencePrice)} · Source:{" "}
                  <span className="font-mono">{selectedInstrument.priceSource}</span> · Held:{" "}
                  <span className="font-semibold text-gray-700">{sellableQty}</span> units
                </p>
              )}
            </div>

            {/* Order Type & Quantity */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="order-type"
                  className="block text-[11px] font-semibold text-gray-600 mb-1"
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
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                >
                  <option value="MARKET">MARKET (Ref Price)</option>
                  <option value="LIMIT">LIMIT</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="order-qty"
                  className="block text-[11px] font-semibold text-gray-600 mb-1"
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
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                />
              </div>
            </div>

            {orderType === "LIMIT" && (
              <div>
                <label
                  htmlFor="limit-price"
                  className="block text-[11px] font-semibold text-gray-600 mb-1"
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
                  placeholder={selectedInstrument?.referencePrice.toString()}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                />
              </div>
            )}

            {/* Estimate box */}
            <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Estimated Order Value</span>
                <span className="font-bold text-gray-900">
                  {formatInrExact(estimatedValue)}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-gray-500">Paper Cash Available</span>
                <span className="font-semibold text-gray-700">
                  {formatInrExact(availableCash)}
                </span>
              </div>
            </div>

            {validationError && (
              <p className="text-[11px] font-medium text-red-600">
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
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 space-y-2.5">
                <p className="text-xs font-bold text-blue-950">
                  Confirm Simulated {side}: {parsedQty} {selectedInstrument?.symbol} @{" "}
                  {formatInrExact(effectivePrice)} ({formatInrExact(estimatedValue)})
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
        <div className="lg:col-span-3 space-y-6">
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-gray-900">Paper Orders</h2>
              <span className="text-[11px] text-gray-500">{orders.length} total</span>
            </div>
            {orders.length === 0 ? (
              <p className="text-xs text-gray-500 py-6 text-center">
                No paper orders placed yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-[10px] uppercase text-gray-500">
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
                      <tr key={ord.id} className="border-b border-gray-100 last:border-0">
                        <td className="py-2.5 pr-3 font-semibold text-gray-900">
                          {ord.symbol}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.side === "BUY"
                                ? "bg-emerald-50 text-finora-emerald"
                                : "bg-red-50 text-red-600"
                            }`}
                          >
                            {ord.side}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-gray-600">{ord.orderType}</td>
                        <td className="py-2.5 pr-3 font-mono">{ord.quantity}</td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-finora-blue">
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-[11px] text-gray-500">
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
              <h2 className="text-sm font-bold text-gray-900">Recent Fills</h2>
              <span className="text-[11px] text-gray-500">
                {transactions.length} fills
              </span>
            </div>
            {transactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-6 text-center">
                No fills recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-[10px] uppercase text-gray-500">
                      <th className="py-2 pr-3">Symbol</th>
                      <th className="py-2 pr-3">Side</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Fill Price</th>
                      <th className="py-2">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.slice(0, 8).map((tx) => (
                      <tr key={tx.id} className="border-b border-gray-100 last:border-0">
                        <td className="py-2.5 pr-3 font-semibold text-gray-900">
                          {tx.symbol}
                        </td>
                        <td className="py-2.5 pr-3">{tx.side}</td>
                        <td className="py-2.5 pr-3 font-mono">{tx.quantity}</td>
                        <td className="py-2.5 pr-3 font-mono">
                          {formatInrExact(tx.fillPrice)}
                        </td>
                        <td className="py-2.5 font-semibold text-gray-900">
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
