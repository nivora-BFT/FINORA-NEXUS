import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { pool } from "./db/index.js";

describe("Phase 8: Reporting, Statements & Audit Center", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildApp({ logger: false, enableRateLimit: false });
    await app.ready();
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it("1. generates reconciled paper statement with explicit disclaimer", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/reports/statement",
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload).data;
    assert.ok(body.disclaimer.includes("NOT A BROKER"));
    assert.equal(body.reconciliation.balanced, true);
    assert.ok(Array.isArray(body.marketDataFreshness));
  });

  it("2. exports CSV for holdings, transactions, and activity", async () => {
    for (const type of ["holdings", "transactions", "activity"]) {
      const res = await app.inject({
        method: "GET",
        url: `/api/reports/export/csv?type=${type}`,
      });
      assert.equal(res.statusCode, 200);
      assert.ok(res.headers["content-type"]?.includes("text/csv"));
      assert.ok(res.payload.includes("FINORA SIMULATED PAPER REPORT"));
    }
  });
});
