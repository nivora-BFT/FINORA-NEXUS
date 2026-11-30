import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./index.js";
import { pool } from "./db/index.js";

describe("Health endpoint", () => {
  after(async () => {
    await pool.end();
  });

  it("returns status ok with real database connectivity and AI disabled", async () => {
    const app = await buildApp({ logger: false });
    await app.ready();

    const res = await app.inject({ method: "GET", url: "/api/health" });
    assert.equal(res.statusCode, 200);

    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.equal(body.data.status, "ok");
    assert.equal(body.data.services.api, true);
    assert.equal(body.data.services.database, true);
    assert.equal(typeof body.data.services.ai, "boolean");
    assert.ok(body.timestamp);

    await app.close();
  });
});
