import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

const needsSsl =
  process.env.PGSSLMODE === "require" ||
  env.databaseUrl.includes("sslmode=require") ||
  env.databaseUrl.includes(".neon.tech");

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
});

export const db = drizzle(pool, { schema });

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
