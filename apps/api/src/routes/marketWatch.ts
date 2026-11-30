import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  getSessionFromToken,
  parseCookieHeader,
} from "../services/authService.js";
import { INVESTIGATED_PROVIDERS } from "../market-data/providerRegistry.js";
import {
  buildMarketWatchList,
  isIndianMarketOpen,
  streamEngine,
} from "../market-data/streamingEngine.js";

const wsClientMessageSchema = z.object({
  action: z.enum(["subscribe", "unsubscribe", "ping"]),
  symbols: z.array(z.string().trim().min(1).max(40)).optional(),
});

export async function marketWatchRoutes(app: FastifyInstance) {
  app.get("/api/market-watch", async (req, reply) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = await getSessionFromToken(cookies[SESSION_COOKIE_NAME]);
    const allowPrivate =
      Boolean(process.env.UPSTOX_ACCESS_TOKEN) &&
      (Boolean(session) || process.env.NODE_ENV !== "production");

    const items = await buildMarketWatchList(allowPrivate);
    return reply.send({
      success: true,
      data: {
        marketOpen: isIndianMarketOpen(),
        activeLiveProviders: INVESTIGATED_PROVIDERS.filter(
          (p) => p.activeInFinora && p.latencyType === "REAL_TIME",
        ).map((p) => p.code),
        wsSubscribers: streamEngine.getSubscriberCount(),
        providers: INVESTIGATED_PROVIDERS,
        items,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/ws/market-data", { websocket: true }, async (socket, req) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = await getSessionFromToken(cookies[SESSION_COOKIE_NAME]);

    // Require session in production; allow local dev/test connection in non-production
    if (process.env.NODE_ENV === "production" && !session) {
      socket.close(1008, "Authentication required");
      return;
    }

    const subId = randomUUID();
    const allowPrivate =
      Boolean(process.env.UPSTOX_ACCESS_TOKEN) && Boolean(session);

    const subscriber = {
      id: subId,
      socket,
      investorId: session?.investor.id ?? null,
      subscribedSymbols: new Set<string>(),
      allowPrivateBrokerFeed: allowPrivate,
    };

    streamEngine.addSubscriber(subscriber);

    socket.send(
      JSON.stringify({
        type: "connected",
        subscriberId: subId,
        marketOpen: isIndianMarketOpen(),
        privateFeedPermitted: allowPrivate,
        timestamp: new Date().toISOString(),
      }),
    );

    socket.on("message", (rawBuf: Buffer | string) => {
      try {
        const parsed = wsClientMessageSchema.parse(JSON.parse(rawBuf.toString()));
        if (parsed.action === "ping") {
          socket.send(
            JSON.stringify({ type: "pong", timestamp: new Date().toISOString() }),
          );
        } else if (parsed.action === "subscribe" && parsed.symbols) {
          for (const s of parsed.symbols) {
            subscriber.subscribedSymbols.add(s.toUpperCase());
          }
          socket.send(
            JSON.stringify({
              type: "subscribed",
              symbols: Array.from(subscriber.subscribedSymbols),
            }),
          );
        } else if (parsed.action === "unsubscribe" && parsed.symbols) {
          for (const s of parsed.symbols) {
            subscriber.subscribedSymbols.delete(s.toUpperCase());
          }
        }
      } catch {
        socket.send(JSON.stringify({ type: "error", message: "Invalid WS message" }));
      }
    });

    socket.on("close", () => {
      streamEngine.removeSubscriber(subId);
    });
  });
}
