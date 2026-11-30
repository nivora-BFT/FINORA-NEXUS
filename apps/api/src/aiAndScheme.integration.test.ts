import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  aiConversations,
  amfiSchemes,
  cashBalances,
  instrumentPriceHistory,
  instruments,
  investors,
  portfolios,
} from "./db/schema.js";
import { stripThinkingTags, type AIProvider } from "./ai/provider.js";
import {
  chatWithWealthAgent,
  validateAiResponse,
} from "./ai/wealthAgent.js";

describe("Phase 2D: Local AI Wealth Agent & AMFI Scheme Mapping", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  const testSchemeCode = `88${Math.floor(1000 + Math.random() * 8999)}`;

  let investorId: string;
  let otherInvestorId: string;
  let portfolioId: string;
  let instrumentId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const [inv] = await db
      .insert(investors)
      .values({
        email: `ai-test-${runId}@finora.test`,
        fullName: "AI Test Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;

    const [other] = await db
      .insert(investors)
      .values({
        email: `ai-other-${runId}@finora.test`,
        fullName: "AI Other Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    otherInvestorId = other.id;

    const [port] = await db
      .insert(portfolios)
      .values({
        investorId,
        name: `AI Test Portfolio (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioId = port.id;

    await db.insert(cashBalances).values({
      portfolioId,
      currency: "INR",
      availableAmount: "75000.0000",
      reservedAmount: "0.0000",
    });

    const [inst] = await db
      .insert(instruments)
      .values({
        symbol: `AIMF_${runId.toUpperCase()}`,
        name: `AI Test Mutual Fund ${runId}`,
        assetClass: "mutual_fund",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "100.0000",
        priceSource: "synthetic_test",
      })
      .returning();
    instrumentId = inst.id;

    await db.insert(amfiSchemes).values({
      schemeCode: testSchemeCode,
      schemeName: `Finora Synthetic Direct Growth ${runId}`,
      lastNav: "123.4500",
      lastNavDate: "2026-11-27",
    });
  });

  after(async () => {
    if (portfolioId) {
      await db.delete(aiConversations).where(eq(aiConversations.portfolioId, portfolioId));
      await db.delete(cashBalances).where(eq(cashBalances.portfolioId, portfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, portfolioId));
    }
    if (instrumentId) {
      await db
        .delete(instrumentPriceHistory)
        .where(eq(instrumentPriceHistory.instrumentId, instrumentId));
      await db.delete(instruments).where(eq(instruments.id, instrumentId));
    }
    await db.delete(amfiSchemes).where(eq(amfiSchemes.schemeCode, testSchemeCode));
    const iIds = [investorId, otherInvestorId].filter(Boolean);
    if (iIds.length > 0) {
      await db.delete(investors).where(inArray(investors.id, iIds));
    }
    await app.close();
    await pool.end();
  });

  it("1. strips thinking tags and validates AI outputs safely", () => {
    assert.equal(stripThinkingTags("<think>internal</think>Hello investor!"), "Hello investor!");
    assert.equal(validateAiResponse("   ").valid, false);
    const flagged = validateAiResponse("You will get guaranteed returns of 20%.");
    assert.equal(flagged.valid, true);
    assert.ok(flagged.sanitized.includes("Compliance Note"));
  });

  it("2. falls back gracefully when Ollama is unavailable", async () => {
    const offlineProvider: AIProvider = {
      providerName: "ollama",
      modelName: "qwen3:1.7b",
      async checkHealth() {
        return {
          connected: false,
          provider: "ollama",
          model: "qwen3:1.7b",
          availableModels: [],
          reason: "Connection refused",
        };
      },
      async generate() {
        throw new Error("Should not be called when offline");
      },
    };

    const res = await chatWithWealthAgent(
      { portfolioId, message: "Summarize my portfolio" },
      investorId,
      offlineProvider,
    );
    assert.equal(res.connected, false);
    assert.ok(res.reply.includes("unavailable"));
    assert.ok(res.reply.includes("75,000"));
  });

  it("3. grounds AI responses, persists conversation history, and enforces isolation", async () => {
    let capturedSystemPrompt = "";
    const onlineProvider: AIProvider = {
      providerName: "ollama",
      modelName: "qwen3:1.7b",
      async checkHealth() {
        return {
          connected: true,
          provider: "ollama",
          model: "qwen3:1.7b",
          availableModels: ["qwen3:1.7b"],
          reason: null,
        };
      },
      async generate({ systemPrompt }) {
        capturedSystemPrompt = systemPrompt;
        return {
          content: "Your paper portfolio has ₹75,000 in cash. Volatility is unavailable.",
          provider: "ollama",
          model: "qwen3:1.7b",
        };
      },
    };

    const chatRes = await chatWithWealthAgent(
      { portfolioId, message: "What is my cash balance?" },
      investorId,
      onlineProvider,
    );
    assert.equal(chatRes.connected, true);
    assert.ok(chatRes.conversationId);
    assert.ok(capturedSystemPrompt.includes("75000"));
    assert.ok(chatRes.sources.unavailableMetrics.length > 0);

    // List conversations via API
    const listRes = await app.inject({
      method: "GET",
      url: `/api/ai/conversations?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(listRes.statusCode, 200);
    assert.equal(JSON.parse(listRes.payload).data.length, 1);

    // Cross-owner delete -> 403
    const crossDel = await app.inject({
      method: "DELETE",
      url: `/api/ai/conversations/${chatRes.conversationId}`,
      headers: { "x-investor-id": otherInvestorId },
    });
    assert.equal(crossDel.statusCode, 403);

    // Owner delete -> 200
    const ownerDel = await app.inject({
      method: "DELETE",
      url: `/api/ai/conversations/${chatRes.conversationId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(ownerDel.statusCode, 200);
  });

  it("4. searches AMFI schemes and maps an instrument explicitly without auto-mapping ambiguous schemes", async () => {
    const searchRes = await app.inject({
      method: "GET",
      url: `/api/market-data/amfi/search?q=${encodeURIComponent(runId)}`,
    });
    assert.equal(searchRes.statusCode, 200);
    const items = JSON.parse(searchRes.payload).data;
    assert.equal(items.length, 1);
    assert.equal(items[0].schemeCode, testSchemeCode);

    // Unknown scheme -> 404
    const badMap = await app.inject({
      method: "POST",
      url: `/api/market-data/instruments/${instrumentId}/map-amfi`,
      payload: { amfiSchemeCode: "000000" },
    });
    assert.equal(badMap.statusCode, 404);

    // Valid explicit mapping -> 200 + records NAV observation
    const okMap = await app.inject({
      method: "POST",
      url: `/api/market-data/instruments/${instrumentId}/map-amfi`,
      payload: { amfiSchemeCode: testSchemeCode },
    });
    assert.equal(okMap.statusCode, 200);
    assert.equal(JSON.parse(okMap.payload).data.lastNav, 123.45);
  });

  it("5. reports real Ollama AI status via /api/ai/status", async () => {
    const res = await app.inject({ method: "GET", url: "/api/ai/status" });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload).data;
    assert.equal(typeof body.connected, "boolean");
    assert.equal(body.model, "qwen3:1.7b");
  });
});
