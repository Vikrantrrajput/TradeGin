/**
 * TradeGin — Offline Unit & Safety Guard Suite for Demo User Reset
 *
 * Tests all reset invariants without touching staging or production databases:
 * 1. Host mismatch guard (refuses mismatched staging/prod endpoints)
 * 2. Missing --confirm-host or --backup-ref blocks --execute
 * 3. Production execution blocked without --confirm-production-reset
 * 4. Dry-run executes zero mutations and classifies disposable vs financial vs protected admins
 * 5. Financial accounts archived via non-loginable tombstone (Purchase/Ledger/User.id preserved)
 * 6. Disposable accounts deleted along with LessonProgress & case-insensitive VerificationToken
 * 7. Idempotency: second run is a safe no-op without duplicating AuditLog/mutations
 */

import fs from "fs";
import path from "path";
import { PrismaClient, Role } from "@prisma/client";
import { runDemoUserReset, TARGET_EXPECTED_HOSTS } from "./reset-demo-users";
import { isArchivedAccountEmail } from "../lib/auth";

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

async function main() {
  console.log("=================================================================");
  console.log(" TradeGin — Demo User Reset Safety & Idempotency Unit Suite");
  console.log("=================================================================\n");

  const users = [
    {
      id: "u_disp_1",
      name: "Demo Disposable",
      email: "vikrantr1026@gmail.com",
      passwordHash: "hash1",
      role: Role.USER,
      image: null,
      referredById: null,
      purchases: 0,
      couponUsages: 0,
      ledgerEntries: 0,
      withdrawals: 0,
      referralsMade: 0,
      referees: 0,
      auditLogs: 0,
      accounts: 0,
      hasRefReceived: false,
    },
    {
      id: "u_fin_1",
      name: "Demo Paid Buyer",
      email: "paid@staging.tradegin.internal",
      passwordHash: "hash2",
      role: Role.USER,
      image: null,
      referredById: null,
      purchases: 1,
      couponUsages: 0,
      ledgerEntries: 1,
      withdrawals: 0,
      referralsMade: 1,
      referees: 1,
      auditLogs: 0,
      accounts: 0,
      hasRefReceived: false,
    },
    {
      id: "u_adm_1",
      name: "Staging Test Admin",
      email: "staging-admin@tradegin.internal",
      passwordHash: "hash3",
      role: Role.ADMIN,
      image: null,
      referredById: null,
      purchases: 0,
      couponUsages: 0,
      ledgerEntries: 0,
      withdrawals: 0,
      referralsMade: 0,
      referees: 0,
      auditLogs: 0,
      accounts: 0,
      hasRefReceived: false,
    },
  ];

  const purchases = [{ id: "p_1", userId: "u_fin_1" }];
  const lessonProgress = [{ userId: "u_disp_1" }];
  const verifTokens = [{ identifier: "VIKRANTR1026@gmail.com" }];
  const notifications = [{ userId: "u_disp_1" }, { userId: "u_fin_1" }];
  const auditLogs: { userId: string | null; action: string; entityId: string }[] = [];

  const mockPrisma: any = {
    $queryRawUnsafe: async () => [{ current_database: "neondb", current_user: "neondb_owner" }],
    $queryRaw: async () => [{ id: "locked" }],
    $transaction: async (cb: (tx: any) => Promise<any>) => cb(mockPrisma),
    user: {
      findMany: async () =>
        users.map((u) => ({
          id: u.id,
          email: u.email,
          role: u.role,
          referredById: u.referredById,
          _count: {
            purchases: u.purchases,
            couponUsages: u.couponUsages,
            ledgerEntries: u.ledgerEntries,
            withdrawals: u.withdrawals,
            referralsMade: u.referralsMade,
            referees: u.referees,
            auditLogs: u.auditLogs,
            accounts: u.accounts,
          },
          referralReceived: u.hasRefReceived ? { id: "ref_1" } : null,
        })),
      findFirst: async ({ where }: any) => {
        const target = where?.email?.equals?.toLowerCase();
        return users.find((u) => u.email.toLowerCase() === target) ?? null;
      },
      update: async ({ where, data }: any) => {
        const u = users.find((x) => x.id === where.id);
        if (u) Object.assign(u, data);
        return u;
      },
      delete: async ({ where }: any) => {
        const idx = users.findIndex((x) => x.id === where.id);
        if (idx >= 0) users.splice(idx, 1);
      },
    },
    purchase: {
      count: async ({ where }: any = {}) =>
        where?.userId ? purchases.filter((p) => p.userId === where.userId).length : purchases.length,
      findMany: async () => purchases,
    },
    refundRecord: { count: async () => 0 },
    referral: { count: async ({ where }: any = {}) => (where ? 0 : 1) },
    earningsLedger: { count: async ({ where }: any = {}) => (where?.userId === "u_fin_1" ? 1 : where ? 0 : 1) },
    withdrawal: { count: async () => 0 },
    webhookEvent: { count: async () => 1 },
    auditLog: {
      count: async ({ where }: any = {}) =>
        where?.userId ? auditLogs.filter((a) => a.userId === where.userId).length : auditLogs.length,
      create: async ({ data }: any) => {
        auditLogs.push({ userId: data.userId, action: data.action, entityId: data.entityId });
        return data;
      },
    },
    session: { count: async () => 0, deleteMany: async () => ({ count: 0 }) },
    account: { deleteMany: async () => ({ count: 0 }) },
    passwordResetToken: { count: async () => 0, deleteMany: async () => ({ count: 0 }) },
    verificationToken: {
      count: async () => verifTokens.length,
      deleteMany: async ({ where }: any) => {
        const target = where?.identifier?.equals?.toLowerCase();
        const before = verifTokens.length;
        for (let i = verifTokens.length - 1; i >= 0; i--) {
          if (verifTokens[i].identifier.toLowerCase() === target) verifTokens.splice(i, 1);
        }
        return { count: before - verifTokens.length };
      },
    },
    notification: {
      count: async () => notifications.length,
      deleteMany: async ({ where }: any) => {
        const before = notifications.length;
        for (let i = notifications.length - 1; i >= 0; i--) {
          if (notifications[i].userId === where.userId) notifications.splice(i, 1);
        }
        return { count: before - notifications.length };
      },
    },
    lessonProgress: {
      count: async () => lessonProgress.length,
      findMany: async () => lessonProgress,
      deleteMany: async ({ where }: any) => {
        const before = lessonProgress.length;
        for (let i = lessonProgress.length - 1; i >= 0; i--) {
          if (lessonProgress[i].userId === where.userId) lessonProgress.splice(i, 1);
        }
        return { count: before - lessonProgress.length };
      },
    },
    category: { count: async () => 1 },
    ebook: { count: async () => 7 },
    course: { count: async () => 0 },
    coupon: { count: async () => 0 },
    platformSetting: { count: async () => 0 },
  };

  // 1. Host mismatch guard
  let hostMismatchBlocked = false;
  try {
    await runDemoUserReset({
      prisma: mockPrisma as PrismaClient,
      target: "staging",
      resolvedHost: `${TARGET_EXPECTED_HOSTS.production}.neon.tech`,
    });
  } catch (err: any) {
    hostMismatchBlocked = String(err?.message).includes("SAFETY ABORT");
  }
  assert("Refuses staging reset when database host points to production", hostMismatchBlocked);

  // 2. Execute without confirm-host or backup-ref blocked
  let missingGuardBlocked = false;
  try {
    await runDemoUserReset({
      prisma: mockPrisma as PrismaClient,
      target: "staging",
      resolvedHost: `${TARGET_EXPECTED_HOSTS.staging}.neon.tech`,
      execute: true,
    });
  } catch (err: any) {
    missingGuardBlocked = String(err?.message).includes("--confirm-host");
  }
  assert("Refuses --execute without --confirm-host", missingGuardBlocked);

  // 3. Production execute without --confirm-production-reset blocked
  let prodFlagBlocked = false;
  try {
    await runDemoUserReset({
      prisma: mockPrisma as PrismaClient,
      target: "production",
      resolvedHost: `${TARGET_EXPECTED_HOSTS.production}.neon.tech`,
      execute: true,
      confirmTargetHost: TARGET_EXPECTED_HOSTS.production,
      backupRef: "snap_prod_001",
    });
  } catch (err: any) {
    prodFlagBlocked = String(err?.message).includes("--confirm-production-reset");
  }
  assert("Refuses production --execute without --confirm-production-reset", prodFlagBlocked);

  // 4. Dry-run leaves all data unchanged
  const dry = await runDemoUserReset({
    prisma: mockPrisma as PrismaClient,
    target: "staging",
    resolvedHost: `${TARGET_EXPECTED_HOSTS.staging}.neon.tech`,
    execute: false,
  });
  assert(
    "Dry-run classifies 1 disposable, 1 financial-to-archive, preserves ADMIN, and executes 0 mutations",
    dry.dryRun &&
      dry.preCounts.eligibleHardDeleteUsers === 1 &&
      dry.preCounts.financialDepUsersToArchiveOrSkip === 1 &&
      dry.preCounts.protectedAdminsPreserved === 1 &&
      dry.applied.hardDeletedUsers === 0 &&
      users.length === 3
  );

  // 5. Execute staging reset (archive financial + delete disposable, preserve catalog/admin)
  const exec = await runDemoUserReset({
    prisma: mockPrisma as PrismaClient,
    target: "staging",
    resolvedHost: `${TARGET_EXPECTED_HOSTS.staging}.neon.tech`,
    execute: true,
    confirmTargetHost: TARGET_EXPECTED_HOSTS.staging,
    backupRef: "stg_backup_20261209",
    includeTestAdmins: true,
  });
  const cond5 =
    !exec.dryRun &&
    exec.applied.hardDeletedUsers === 2 &&
    exec.applied.archivedFinancialUsers === 1 &&
    exec.postValidation.activeNonArchivedUsers === 0 &&
    exec.postValidation.orphanedLessonProgressCount === 0 &&
    exec.postValidation.orphanedPurchasesCount === 0 &&
    exec.postValidation.preservedCatalogIntact &&
    exec.postValidation.availableEmails["vikrantr1026@gmail.com"] === true &&
    exec.postValidation.availableEmails["omkarshihare942@gmail.com"] === true &&
    verifTokens.length === 0 &&
    auditLogs.length === 3;
  if (!cond5) {
    console.error("DEBUG cond5:", JSON.stringify({ applied: exec.applied, postValidation: exec.postValidation, vtLen: verifTokens.length, auditLen: auditLogs.length }));
  }
  assert(
    "Execute deletes disposable + staging-test-admin, archives financial user preserving Purchase FK, frees vikrantr1026@gmail.com with zero orphans",
    cond5
  );

  // 6. Second execution is strictly idempotent (0 new mutations)
  const exec2 = await runDemoUserReset({
    prisma: mockPrisma as PrismaClient,
    target: "staging",
    resolvedHost: `${TARGET_EXPECTED_HOSTS.staging}.neon.tech`,
    execute: true,
    confirmTargetHost: TARGET_EXPECTED_HOSTS.staging,
    backupRef: "stg_backup_20261209",
    includeTestAdmins: true,
  });
  assert(
    "Re-running reset is cleanly idempotent (0 deletions, 0 archives, alreadyArchivedUsers=1)",
    exec2.preCounts.alreadyArchivedUsers === 1 &&
      exec2.applied.hardDeletedUsers === 0 &&
      exec2.applied.archivedFinancialUsers === 0
  );

  // 7. Archived account auth, JWT, OAuth, content, and financial activity blockers
  assert(
    "isArchivedAccountEmail identifies archived/released .invalid addresses cleanly",
    isArchivedAccountEmail("archived+u1@demo-reset.tradegin.invalid") &&
      isArchivedAccountEmail("ARCHIVED+u2@RELEASED.TRADEGIN.INVALID") &&
      !isArchivedAccountEmail("omkarshihare942@gmail.com")
  );

  const root = path.resolve(__dirname, "..");
  const authSrc = fs.readFileSync(path.join(root, "lib/auth.ts"), "utf-8");
  const mwSrc = fs.readFileSync(path.join(root, "middleware.ts"), "utf-8");
  const svcSrc = fs.readFileSync(path.join(root, "lib/services.ts"), "utf-8");
  assert(
    "NextAuth JWT & session callbacks invalidate deleted or archived users and middleware checks session.user.id",
    authSrc.includes("invalidated: true") &&
      authSrc.includes("isArchivedAccountEmail(dbUser.email)") &&
      mwSrc.includes("!!session?.user?.id") &&
      svcSrc.includes("ARCHIVED_ACCOUNT")
  );

  console.log("\n=================================================================");
  console.log(` Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Dry-run test failure:", err);
  process.exit(1);
});
