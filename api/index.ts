import type { IncomingMessage, ServerResponse } from "node:http";
import { buildApp } from "../apps/api/dist/index.js";

let appPromise: ReturnType<typeof buildApp> | null = null;

function getApp() {
  if (!appPromise) {
    appPromise = buildApp({ logger: true }).then(async (app) => {
      await app.ready();
      return app;
    });
  }
  return appPromise;
}

/**
 * Official Vercel Node/Fastify serverless entrypoint.
 * Reuses the initialized Fastify instance across warm invocations.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getApp();
  app.server.emit("request", req, res);
}
