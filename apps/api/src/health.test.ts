import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { healthRoutes } from "./routes/health.ts";

describe("Health endpoint", () => {
  it("returns status ok with services info", async () => {
    const app = Fastify();
    await app.register(healthRoutes);
    await app.ready();

    const res = await app.inject({ method: "GET", url: "/api/health" });
    assert.equal(res.statusCode, 200);

    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.equal(body.data.status, "ok");
    assert.equal(body.data.services.api, true);
    assert.ok(body.timestamp);

    await app.close();
  });
});
