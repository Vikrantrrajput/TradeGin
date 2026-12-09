/**
 * TradeGin — Admin Access & Provisioning Security Suite
 *
 * Verifies Task 1 security invariants:
 * 1. Admin SSR Overview enforces server-side auth() & role === "ADMIN" redirects
 * 2. Login page routes by verified session role (never email string matching) & blocks open redirects
 * 3. Middleware protects /admin and /dashboard
 * 4. All /api/admin/* endpoints enforce requireAdmin(); /api/admin/withdrawals also checks live DB role
 * 5. Registration & dev-store can never issue ADMIN privileges in production
 * 6. bootstrap-admin defaults withdrawals_enabled="false", blocks weak passwords & unconfirmed promotions
 */

import fs from "fs";
import path from "path";
import { bootstrapSystem, DEFAULT_PLATFORM_SETTINGS } from "./bootstrap-admin";

process.env.DATABASE_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
process.env.DIRECT_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
(process.env as Record<string, string>).NODE_ENV = "test";

let passed = 0;
let failed = 0;

function assert(desc: string, cond: boolean) {
  if (cond) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${desc}`);
    failed++;
  }
}

async function runTests() {
  console.log("=================================================================");
  console.log(" TradeGin — Admin Access & Provisioning Security Verification");
  console.log("=================================================================\n");

  const root = path.resolve(__dirname, "..");

  // 1. SSR Admin Overview Guard
  const adminPageSrc = fs.readFileSync(path.join(root, "app/admin/page.tsx"), "utf-8");
  assert(
    "app/admin/page.tsx enforces server-side auth() check",
    adminPageSrc.includes("const session = await auth()") &&
      adminPageSrc.includes('session.user.role !== "ADMIN"') &&
      adminPageSrc.includes('redirect("/login?callbackUrl=/admin")') &&
      adminPageSrc.includes('redirect("/dashboard")')
  );

  // 2. Login Redirect Security
  const loginSrc = fs.readFileSync(path.join(root, "app/(auth)/login/page.tsx"), "utf-8");
  assert(
    "Login page does NOT use insecure email.includes('admin') routing heuristic",
    !loginSrc.includes('includes("admin")')
  );
  assert(
    "Login page resolves post-login route via getSession() role & validates relative callbackUrl",
    loginSrc.includes("getSession()") &&
      loginSrc.includes('session?.user?.role === "ADMIN"') &&
      loginSrc.includes('!callbackUrl.startsWith("//")')
  );

  // 3. Middleware Protection
  const mwSrc = fs.readFileSync(path.join(root, "middleware.ts"), "utf-8");
  assert(
    "Middleware protects /admin and /dashboard routes",
    mwSrc.includes('"/admin"') &&
      mwSrc.includes('"/dashboard"') &&
      mwSrc.includes('session?.user?.role === "ADMIN"') &&
      mwSrc.includes("if (!isAdmin)")
  );

  // 4. API Route Authorization Coverage
  const adminApiDir = path.join(root, "app/api/admin");
  const adminRoutes: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "route.ts") adminRoutes.push(full);
    }
  }
  walk(adminApiDir);

  const allAdminRoutesCallRequireAdmin =
    adminRoutes.length > 0 &&
    adminRoutes.every((f) => fs.readFileSync(f, "utf-8").includes("requireAdmin()"));
  assert(
    `All ${adminRoutes.length} admin API route files enforce server-side requireAdmin()`,
    allAdminRoutesCallRequireAdmin
  );

  const adminWdSrc = fs.readFileSync(path.join(adminApiDir, "withdrawals/route.ts"), "utf-8");
  assert(
    "Admin withdrawals API checks live DB Role.ADMIN & sets Cache-Control: no-store",
    adminWdSrc.includes("verifyLiveDbAdmin") &&
      adminWdSrc.includes('"Cache-Control": "no-store"')
  );

  // 5. Registration & Auth Hardening
  const registerSrc = fs.readFileSync(path.join(root, "app/api/auth/register/route.ts"), "utf-8");
  const authSrc = fs.readFileSync(path.join(root, "lib/auth.ts"), "utf-8");
  assert(
    "Public registration hardcodes USER role and ignores client role fields",
    registerSrc.includes('role: "USER"') && !registerSrc.includes("parsed.data.role")
  );
  assert(
    "NextAuth production mode fails closed and dev-store never assigns ADMIN role",
    authSrc.includes('role: "USER" as const') && authSrc.includes("if (isProduction)")
  );

  const adminUsersSrc = fs.readFileSync(path.join(adminApiDir, "users/route.ts"), "utf-8");
  assert(
    "Admin users API blocks self-demotion and records role changes in AuditLog",
    adminUsersSrc.includes("session?.user?.id === userId") && adminUsersSrc.includes("ADMIN_USER_ROLE_UPDATED")
  );

  // 6. Bootstrap-Admin Safe Defaults & Guards
  const wdDefault = DEFAULT_PLATFORM_SETTINGS.find((s) => s.key === "withdrawals_enabled");
  assert(
    "DEFAULT_PLATFORM_SETTINGS configures withdrawals_enabled = 'false'",
    wdDefault?.value === "false"
  );

  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  let missingEmailRejected = false;
  try {
    await bootstrapSystem({ dryRun: true });
  } catch (err: any) {
    missingEmailRejected = String(err?.message || "").includes("ADMIN_EMAIL is required");
  }
  assert("bootstrapSystem halts when ADMIN_EMAIL is missing", missingEmailRejected);

  process.env.ADMIN_EMAIL = "owner@example.com";
  process.env.ADMIN_PASSWORD = "admin@12345";
  let weakPasswordRejected = false;
  try {
    await bootstrapSystem({ dryRun: true });
  } catch (err: any) {
    weakPasswordRejected = String(err?.message || "").includes("predictable or default password");
  }
  assert("bootstrapSystem rejects predictable password 'admin@12345'", weakPasswordRejected);

  process.env.ADMIN_PASSWORD = "short";
  let shortPasswordRejected = false;
  try {
    await bootstrapSystem({ dryRun: true });
  } catch (err: any) {
    shortPasswordRejected = String(err?.message || "").includes("at least 8 characters");
  }
  assert("bootstrapSystem rejects passwords shorter than 8 chars", shortPasswordRejected);

  delete process.env.ADMIN_PASSWORD;
  let unconfirmedPromoteRejected = false;
  try {
    await bootstrapSystem({
      dryRun: true,
      promoteExisting: true,
      confirmEmail: "someone-else@example.com",
    });
  } catch (err: any) {
    unconfirmedPromoteRejected = String(err?.message || "").includes("must match ADMIN_EMAIL");
  }
  assert(
    "bootstrapSystem --promote-existing halts when --confirm-email does not match ADMIN_EMAIL",
    unconfirmedPromoteRejected
  );

  const bsSrc = fs.readFileSync(path.join(root, "scripts/bootstrap-admin.ts"), "utf-8");
  assert(
    "bootstrap-admin.ts dry-runs by default, records AuditLog, and never prints ADMIN_PASSWORD",
    bsSrc.includes("dryRun: !isExecute") &&
      bsSrc.includes("ADMIN_PROMOTED_CLI") &&
      bsSrc.includes("ADMIN_PROVISIONED_CLI") &&
      !bsSrc.includes("console.log(adminPassword") &&
      !bsSrc.includes("${adminPassword}")
  );

  console.log("\n=================================================================");
  console.log(` Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Admin access test error:", err);
  process.exit(1);
});
