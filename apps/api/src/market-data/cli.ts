import { pool } from "../db/index.js";
import { runAmfiIngestion } from "./ingestionService.js";

async function main() {
  console.log("Starting manual AMFI NAV ingestion...");
  const summary = await runAmfiIngestion();
  console.log("AMFI Ingestion Summary:", JSON.stringify(summary, null, 2));
  await pool.end();
  if (summary.status === "FAILED") {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("AMFI ingestion crashed:", err);
  await pool.end();
  process.exit(1);
});
