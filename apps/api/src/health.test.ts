import { createServer } from "node:http";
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

  it("enforces strict CORS allowlist in public mode for finoranexus.web.app", async () => {
    const prevMode = process.env.FINORA_MODE;
    process.env.FINORA_MODE = "public";
    try {
      const app = await buildApp({ logger: false });
      await app.ready();

      const allowed = await app.inject({
        method: "OPTIONS",
        url: "/api/health",
        headers: {
          origin: "https://finoranexus.web.app",
          "access-control-request-method": "GET",
        },
      });
      assert.equal(allowed.headers["access-control-allow-origin"], "https://finoranexus.web.app");

      const blocked = await app.inject({
        method: "OPTIONS",
        url: "/api/health",
        headers: {
          origin: "https://evil.example.com",
          "access-control-request-method": "GET",
        },
      });
      assert.equal(blocked.headers["access-control-allow-origin"], undefined);

      await app.close();
    } finally {
      if (prevMode === undefined) {
        delete process.env.FINORA_MODE;
      } else {
        process.env.FINORA_MODE = prevMode;
      }
    }
  });

  it("handles Vercel serverless request dispatch via app.server.emit", async () => {
    const app = await buildApp({ logger: false });
    await app.ready();

    const server = createServer((req, res) => {
      app.server.emit("request", req, res);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");

    try {
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        success: boolean;
        data: { status: string; services: { api: boolean; database: boolean } };
      };
      assert.equal(body.success, true);
      assert.equal(body.data.status, "ok");
      assert.equal(body.data.services.api, true);
      assert.equal(body.data.services.database, true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await app.close();
    }
  });
});
