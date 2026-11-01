import { loadAndValidateIntegrationEnv } from "./harness";
import { execSync } from "child_process";

async function main() {
  const cfg = loadAndValidateIntegrationEnv();
  const env = {
    ...process.env,
    DATABASE_URL: cfg.directUrl,
    DIRECT_URL: cfg.directUrl,
  };
  const out = execSync("npx.cmd prisma migrate status", {
    cwd: process.cwd(),
    env,
    encoding: "utf-8",
  });
  console.log(out);
}

main().catch((err) => {
  console.error("Migration status check error:", err.message);
  process.exit(1);
});

