/**
 * TradeGin — Deploy Migrations to Isolated Integration Branch
 * 
 * Uses harness validation to guarantee safety:
 * Only connects to the approved disposable integration branch.
 */

import { loadAndValidateIntegrationEnv, APPROVED_INTEGRATION_DIRECT_HOST } from "./harness";
import { execSync } from "child_process";

async function main() {
  console.log("=== TradeGin: Deploy Migrations to Disposable Integration Database ===");
  const cfg = loadAndValidateIntegrationEnv();

  if (!cfg.directHost.includes(APPROVED_INTEGRATION_DIRECT_HOST)) {
    throw new Error(`Host mismatch: ${cfg.directHost} vs approved ${APPROVED_INTEGRATION_DIRECT_HOST}`);
  }

  console.log(`Validated disposable integration target host: ${cfg.directHost}`);
  console.log(`Target database: ${cfg.database}`);

  // Set DATABASE_URL and DIRECT_URL in child environment
  const env = {
    ...process.env,
    DATABASE_URL: cfg.directUrl,
    DIRECT_URL: cfg.directUrl,
  };

  console.log("Running 'prisma migrate deploy'...");
  const output = execSync("npx.cmd prisma migrate deploy", {
    cwd: process.cwd(),
    env,
    encoding: "utf-8",
  });

  console.log(output);
  console.log("Migration deploy completed successfully!");
}

main().catch((err) => {
  console.error("Migration deploy failed:", err.message);
  process.exit(1);
});

