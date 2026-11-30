import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Load root .env if present (Node 24 built-in)
const rootEnv = resolve(process.cwd(), "../../.env");
const localEnv = resolve(process.cwd(), ".env");
if (existsSync(localEnv)) {
  process.loadEnvFile(localEnv);
} else if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

// ── Environment configuration ──
export const env = {
  port: parseInt(process.env.API_PORT || "3001", 10),
  host: process.env.API_HOST || "0.0.0.0",
  databaseUrl:
    process.env.DATABASE_URL || "postgresql://finora:finora_dev@localhost:5432/finora_dev",
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL || "qwen3:1.7b",
} as const;
