import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { FinoraDeploymentMode } from "@finora/shared";

// Load root .env if present (Node 22.6+/24 built-in)
if (typeof process.loadEnvFile === "function") {
  const rootEnv = resolve(process.cwd(), "../../.env");
  const localEnv = resolve(process.cwd(), ".env");
  if (existsSync(localEnv)) {
    process.loadEnvFile(localEnv);
  } else if (existsSync(rootEnv)) {
    process.loadEnvFile(rootEnv);
  }
}

/**
 * Strictly parse server-side FINORA_MODE ("local" | "public").
 * Defaults safely to "local" when unset; rejects any unrecognized value.
 */
export function parseFinoraMode(raw = process.env.FINORA_MODE): FinoraDeploymentMode {
  if (raw === undefined || raw.trim() === "") {
    return "local";
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "local" || normalized === "public") {
    return normalized;
  }
  throw new Error(`Invalid FINORA_MODE "${raw}": must be "local" or "public".`);
}

// ── Environment configuration ──
export const env = {
  port: parseInt(process.env.PORT || process.env.API_PORT || "3001", 10),
  host: process.env.API_HOST || "0.0.0.0",
  databaseUrl:
    process.env.DATABASE_URL || "postgresql://finora:finora_dev@localhost:5432/finora_dev",
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL || "qwen3:1.7b",
  get finoraMode(): FinoraDeploymentMode {
    return parseFinoraMode(process.env.FINORA_MODE);
  },
} as const;
