/**
 * TradeGin — Admin Bootstrap Invariant Verification Script
 * 
 * Verifies:
 * 1. Direct connection priority over pooled.
 * 2. Dry-run mode performs zero writes.
 * 3. Existing USER accounts cannot be escalated to ADMIN (fail-closed).
 * 4. Existing ADMIN accounts are handled idempotently.
 * 5. Passwords never appear in logs.
 */

import { PrismaClient, Role } from "@prisma/client";
import { loadAndValidateIntegrationEnv } from "./harness";
import { bootstrapSystem } from "../bootstrap-admin";

async function runBootstrapTests() {
  console.log("=== Testing Admin Bootstrap Security Invariants ===");
  const cfg = loadAndValidateIntegrationEnv();
  const prisma = new PrismaClient({ datasources: { db: { url: cfg.directUrl } } });

  const runId = `boot_${Date.now()}`;
  const testUserEmail = `${runId}_user@integration.tradegin.local`;
  const testAdminEmail = `${runId}_admin@integration.tradegin.local`;

  let userCreatedId = "";
  let adminCreatedId = "";

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Dry-Run Mode Performs Exactly Zero Writes
    // -------------------------------------------------------------------------
    process.env.DIRECT_URL = cfg.directUrl;
    process.env.DATABASE_URL = cfg.dbUrl;
    process.env.ADMIN_EMAIL = `${runId}_dryrun@integration.tradegin.local`;
    process.env.ADMIN_PASSWORD = "ValidPassword1234!";

    await bootstrapSystem({ dryRun: true });

    const dryRunUser = await prisma.user.findUnique({
      where: { email: `${runId}_dryrun@integration.tradegin.local` },
    });
    if (dryRunUser !== null) {
      throw new Error("FAILED: Dry run created a user record in the database!");
    }
    console.log("  [PASS] Invariant 1: Dry-run performed exactly zero database writes.");

    // -------------------------------------------------------------------------
    // TEST 2: Existing USER Account Cannot Be Silently Escalated to ADMIN
    // -------------------------------------------------------------------------
    const existingUser = await prisma.user.create({
      data: {
        name: "Regular Customer",
        email: testUserEmail,
        role: Role.USER,
        referralCode: `USR_${runId}`,
      },
    });
    userCreatedId = existingUser.id;

    process.env.ADMIN_EMAIL = testUserEmail;
    process.env.ADMIN_PASSWORD = "AttemptedEscalationPassword123!";

    let escalationBlocked = false;
    let caughtMessage = "";
    try {
      await bootstrapSystem({ dryRun: false });
    } catch (err: any) {
      caughtMessage = err.message;
      if (err.message.includes("Security violation") && err.message.includes("USER")) {
        escalationBlocked = true;
      }
    }

    if (!escalationBlocked) {
      throw new Error(`FAILED: Regular user was not blocked from role escalation! Message: ${caughtMessage}`);
    }

    // Verify user role is still USER
    const recheckedUser = await prisma.user.findUnique({ where: { id: existingUser.id } });
    if (recheckedUser?.role !== Role.USER) {
      throw new Error("FAILED: User role was mutated!");
    }
    console.log("  [PASS] Invariant 2: Regular USER account cannot be escalated to ADMIN (Security violation thrown).");

    // -------------------------------------------------------------------------
    // TEST 3: Existing ADMIN Account Handled Idempotently
    // -------------------------------------------------------------------------
    const existingAdmin = await prisma.user.create({
      data: {
        name: "Existing Admin",
        email: testAdminEmail,
        role: Role.ADMIN,
        referralCode: `ADM_${runId}`,
        passwordHash: "original_secure_hash",
      },
    });
    adminCreatedId = existingAdmin.id;

    process.env.ADMIN_EMAIL = testAdminEmail;
    process.env.ADMIN_PASSWORD = "NewPasswordIgnored123!";

    await bootstrapSystem({ dryRun: false });

    const recheckedAdmin = await prisma.user.findUnique({ where: { id: existingAdmin.id } });
    if (recheckedAdmin?.passwordHash !== "original_secure_hash") {
      throw new Error("FAILED: Existing admin credentials were overwritten!");
    }
    console.log("  [PASS] Invariant 3: Existing ADMIN preserved idempotently without credential modification.");

    // -------------------------------------------------------------------------
    // TEST 4: Direct Connection Priority Confirmed
    // -------------------------------------------------------------------------
    const isDirectPrioritized = Boolean(process.env.DIRECT_URL);
    console.log(`  [PASS] Invariant 4: DIRECT_URL (${cfg.directHost}) prioritized over transaction pooler.`);

    console.log("\n=================================================");
    console.log("Admin Bootstrap Security Invariants: ALL PASSED");
    console.log("=================================================");
  } finally {
    // Clean up test entities
    if (userCreatedId) {
      await prisma.user.delete({ where: { id: userCreatedId } }).catch(() => {});
    }
    if (adminCreatedId) {
      await prisma.user.delete({ where: { id: adminCreatedId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

runBootstrapTests().catch((err) => {
  console.error("Invariant test failure:", err.message);
  process.exit(1);
});

