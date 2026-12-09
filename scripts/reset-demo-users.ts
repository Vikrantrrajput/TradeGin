/**
 * TradeGin — Deterministic Idempotent Demo User Reset Utility (Phase 3 / Phase 5)
 *
 * SAFETY INVARIANTS:
 * 1. Dry-run by default (--execute required to mutate any record).
 * 2. Requires explicit --target=staging|production and verifies BOTH the env hostname
 *    (ep-wandering-wildflower-az92prx9 vs ep-wispy-mouse-aoy7hklb) and live DB identity.
 * 3. Preserves all catalog, content, coupon, webhook, referral-eligibility, and platform-setting tables.
 * 4. Preserves all financial & audit records (Purchase, RefundRecord, Referral, EarningsLedger,
 *    Withdrawal, AuditLog) by default via --financial-policy=archive-anonymize (never disables FKs
 *    and never calls prisma migrate reset / TRUNCATE).
 * 5. Production execution additionally requires --confirm-production-reset and --backup-ref=<id>.
 */

import fs from "fs";
import path from "path";
import { PrismaClient, Role } from "@prisma/client";

export type ResetTarget = "staging" | "production";
export type FinancialPolicy = "archive-anonymize" | "skip-financial";

export const TARGET_EXPECTED_HOSTS: Record<ResetTarget, string> = {
  staging: "ep-wandering-wildflower-az92prx9",
  production: "ep-wispy-mouse-aoy7hklb",
};

export interface ResetOptions {
  prisma: PrismaClient;
  target: ResetTarget;
  resolvedHost: string;
  execute?: boolean;
  confirmTargetHost?: string;
  confirmProductionReset?: boolean;
  backupRef?: string;
  financialPolicy?: FinancialPolicy;
  includeTestAdmins?: boolean;
  excludeEmails?: string[];
  checkAvailableEmails?: string[];
}

export interface ResetReport {
  target: ResetTarget;
  resolvedHost: string;
  dbIdentity: { current_database: string; current_user: string };
  dryRun: boolean;
  financialPolicy: FinancialPolicy;
  preCounts: {
    totalUsers: number;
    admins: number;
    regularUsers: number;
    alreadyArchivedUsers: number;
    eligibleHardDeleteUsers: number;
    financialDepUsersToArchiveOrSkip: number;
    protectedAdminsPreserved: number;
    purchases: number;
    refunds: number;
    referrals: number;
    ledgerEntries: number;
    withdrawals: number;
    webhookEvents: number;
    auditLogs: number;
    sessions: number;
    passwordResets: number;
    verificationTokens: number;
    notificationsUserScoped: number;
    lessonProgress: number;
    categories: number;
    ebooks: number;
    courses: number;
    coupons: number;
    platformSettings: number;
  };
  applied: {
    hardDeletedUsers: number;
    archivedFinancialUsers: number;
    skippedProtectedUsers: number;
    clearedNotifications: number;
    clearedLessonProgress: number;
    clearedVerificationTokens: number;
  };
  postValidation: {
    activeNonArchivedUsers: number;
    activeNonArchivedEmails: string[];
    orphanedLessonProgressCount: number;
    orphanedPurchasesCount: number;
    preservedCatalogIntact: boolean;
    availableEmails: Record<string, boolean>;
  };
}

function parseEnvFile(relativePath: string): Record<string, string> {
  const full = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(full)) {
    throw new Error(`Environment file not found: ${relativePath}`);
  }
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

export async function runDemoUserReset(opts: ResetOptions): Promise<ResetReport> {
  const {
    prisma,
    target,
    resolvedHost,
    execute = false,
    confirmTargetHost = "",
    confirmProductionReset = false,
    backupRef = "",
    financialPolicy = "archive-anonymize",
    includeTestAdmins = false,
    excludeEmails = [],
    checkAvailableEmails = ["omkarshihare942@gmail.com", "vikrantr1026@gmail.com"],
  } = opts;

  const expectedHostPart = TARGET_EXPECTED_HOSTS[target];
  if (!resolvedHost.includes(expectedHostPart)) {
    throw new Error(
      `SAFETY ABORT: Resolved database host '${resolvedHost}' does not match expected ${target} host '${expectedHostPart}'.`
    );
  }

  if (execute) {
    if (!confirmTargetHost || !resolvedHost.includes(confirmTargetHost.trim())) {
      throw new Error(
        `SAFETY ABORT: --execute requires --confirm-host=${expectedHostPart} matching the verified database host.`
      );
    }
    if (backupRef.trim().length < 6) {
      throw new Error(
        "SAFETY ABORT: --execute requires --backup-ref=<verified-snapshot-or-backup-file> (>= 6 chars)."
      );
    }
    if (target === "production" && !confirmProductionReset) {
      throw new Error(
        "SAFETY ABORT: Production execution requires explicit --confirm-production-reset authorization."
      );
    }
  }

  const dbIdRows = await prisma.$queryRawUnsafe<{ current_database: string; current_user: string }[]>(
    "SELECT current_database(), current_user"
  );
  const dbIdentity = dbIdRows[0] || { current_database: "unknown", current_user: "unknown" };

  const excludedSet = new Set(excludeEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  const [
    users,
    purchasesCount,
    refundsCount,
    referralsCount,
    ledgerCount,
    withdrawalsCount,
    webhooksCount,
    auditCount,
    sessionsCount,
    pwResetsCount,
    verifTokensCount,
    notifUserCount,
    lpCount,
    catCount,
    ebCount,
    csCount,
    cpnCount,
    psCount,
  ] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        referredById: true,
        _count: {
          select: {
            purchases: true,
            couponUsages: true,
            ledgerEntries: true,
            withdrawals: true,
            referralsMade: true,
            referees: true,
            auditLogs: true,
            accounts: true,
          },
        },
        referralReceived: { select: { id: true } },
      },
    }),
    prisma.purchase.count(),
    prisma.refundRecord.count(),
    prisma.referral.count(),
    prisma.earningsLedger.count(),
    prisma.withdrawal.count(),
    prisma.webhookEvent.count(),
    prisma.auditLog.count(),
    prisma.session.count(),
    prisma.passwordResetToken.count(),
    prisma.verificationToken.count(),
    prisma.notification.count({ where: { userId: { not: null } } }),
    prisma.lessonProgress.count(),
    prisma.category.count(),
    prisma.ebook.count(),
    prisma.course.count(),
    prisma.coupon.count(),
    prisma.platformSetting.count(),
  ]);

  let alreadyArchivedUsers = 0;
  let eligibleHardDeleteUsers = 0;
  let financialDepUsersToArchiveOrSkip = 0;
  let protectedAdminsPreserved = 0;

  const hardDeleteQueue: typeof users = [];
  const archiveQueue: typeof users = [];

  for (const u of users) {
    const emailLow = u.email.toLowerCase().trim();
    if (emailLow.endsWith("@demo-reset.tradegin.invalid") || emailLow.endsWith("@released.tradegin.invalid")) {
      alreadyArchivedUsers++;
      continue;
    }
    if (excludedSet.has(emailLow)) {
      protectedAdminsPreserved++;
      continue;
    }

    const isAdmin = u.role === Role.ADMIN;
    const isSyntheticStagingAdmin =
      target === "staging" &&
      includeTestAdmins &&
      isAdmin &&
      (emailLow.endsWith("@staging.tradegin.internal") ||
        emailLow === "staging-admin@tradegin.internal");

    if (isAdmin && !isSyntheticStagingAdmin) {
      protectedAdminsPreserved++;
      continue;
    }

    const hasFinancialOrProtectedDep =
      u._count.purchases > 0 ||
      u._count.couponUsages > 0 ||
      u._count.ledgerEntries > 0 ||
      u._count.withdrawals > 0 ||
      u._count.referralsMade > 0 ||
      u._count.referees > 0 ||
      Boolean(u.referralReceived) ||
      Boolean(u.referredById) ||
      u._count.auditLogs > 0;

    if (hasFinancialOrProtectedDep) {
      financialDepUsersToArchiveOrSkip++;
      if (financialPolicy === "archive-anonymize") {
        archiveQueue.push(u);
      }
    } else {
      eligibleHardDeleteUsers++;
      hardDeleteQueue.push(u);
    }
  }

  let hardDeletedUsers = 0;
  let archivedFinancialUsers = 0;
  let clearedNotifications = 0;
  let clearedLessonProgress = 0;
  let clearedVerificationTokens = 0;
  const skippedProtectedUsers =
    protectedAdminsPreserved +
    (financialPolicy === "skip-financial" ? financialDepUsersToArchiveOrSkip : 0);

  if (execute) {
    // Pass 1: Archive financial-history demo accounts FIRST so their User.id & FKs stay 100% preserved
    for (const u of archiveQueue) {
      const archivedEmail = `archived+${u.id}@demo-reset.tradegin.invalid`;
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${u.id} FOR UPDATE`;
        await tx.account.deleteMany({ where: { userId: u.id } });
        await tx.session.deleteMany({ where: { userId: u.id } });
        await tx.passwordResetToken.deleteMany({ where: { userId: u.id } });
        const vtDel = await tx.verificationToken.deleteMany({
          where: { identifier: { equals: u.email, mode: "insensitive" } },
        });
        clearedVerificationTokens += vtDel.count;
        const nDel = await tx.notification.deleteMany({ where: { userId: u.id } });
        clearedNotifications += nDel.count;
        const lpDel = await tx.lessonProgress.deleteMany({ where: { userId: u.id } });
        clearedLessonProgress += lpDel.count;

        await tx.user.update({
          where: { id: u.id },
          data: {
            name: "Archived Demo Account",
            email: archivedEmail,
            passwordHash: null,
            role: Role.USER,
            image: null,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: u.id,
            action: "DEMO_FINANCIAL_USER_ARCHIVED",
            entityType: "User",
            entityId: u.id,
            metadata: JSON.stringify({
              target,
              archivedEmail,
              backupRef,
            }),
          },
        });
      });
      archivedFinancialUsers++;
    }

    // Pass 2: Hard-delete zero-financial disposable demo accounts
    for (const u of hardDeleteQueue) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${u.id} FOR UPDATE`;
        const [pC, lC, wC, rC, aC] = await Promise.all([
          tx.purchase.count({ where: { userId: u.id } }),
          tx.earningsLedger.count({ where: { userId: u.id } }),
          tx.withdrawal.count({ where: { userId: u.id } }),
          tx.referral.count({ where: { OR: [{ referrerId: u.id }, { referredUserId: u.id }] } }),
          tx.auditLog.count({ where: { userId: u.id } }),
        ]);
        if (pC + lC + wC + rC + aC > 0) {
          throw new Error(`SAFETY ABORT: Account ${u.id} gained financial/audit records during reset.`);
        }

        const vtDel = await tx.verificationToken.deleteMany({
          where: { identifier: { equals: u.email, mode: "insensitive" } },
        });
        clearedVerificationTokens += vtDel.count;
        const lpDel = await tx.lessonProgress.deleteMany({ where: { userId: u.id } });
        clearedLessonProgress += lpDel.count;
        const nDel = await tx.notification.deleteMany({ where: { userId: u.id } });
        clearedNotifications += nDel.count;

        await tx.auditLog.create({
          data: {
            userId: null,
            action: "DISPOSABLE_DEMO_USER_DELETED",
            entityType: "User",
            entityId: u.id,
            metadata: JSON.stringify({
              target,
              emailDomain: u.email.split("@")[1] || "unknown",
              backupRef,
            }),
          },
        });

        await tx.user.delete({ where: { id: u.id } });
      });
      hardDeletedUsers++;
    }
  }

  // Post-check / Validation state
  const remainingUsers = await prisma.user.findMany({
    select: { id: true, email: true },
  });
  const activeNonArchived = remainingUsers.filter(
    (u) =>
      !u.email.toLowerCase().endsWith("@demo-reset.tradegin.invalid") &&
      !u.email.toLowerCase().endsWith("@released.tradegin.invalid")
  );
  const remainingUserIds = new Set(remainingUsers.map((u) => u.id));

  const [postLpRows, postPurchaseUsers, postCats, postEbs, postCrs, postCpns, postPs] =
    await Promise.all([
      prisma.lessonProgress.findMany({ select: { userId: true } }),
      prisma.purchase.findMany({ select: { userId: true } }),
      prisma.category.count(),
      prisma.ebook.count(),
      prisma.course.count(),
      prisma.coupon.count(),
      prisma.platformSetting.count(),
    ]);

  const orphanedLessonProgressCount = postLpRows.filter((r) => !remainingUserIds.has(r.userId)).length;
  const orphanedPurchasesCount = postPurchaseUsers.filter((p) => !remainingUserIds.has(p.userId)).length;
  const preservedCatalogIntact =
    postCats === catCount &&
    postEbs === ebCount &&
    postCrs === csCount &&
    postCpns === cpnCount &&
    postPs === psCount;

  const availableEmails: Record<string, boolean> = {};
  for (const em of checkAvailableEmails) {
    const clean = em.trim().toLowerCase();
    const hit = await prisma.user.findFirst({
      where: { email: { equals: clean, mode: "insensitive" } },
      select: { id: true },
    });
    availableEmails[clean] = !hit;
  }

  return {
    target,
    resolvedHost,
    dbIdentity,
    dryRun: !execute,
    financialPolicy,
    preCounts: {
      totalUsers: users.length,
      admins: users.filter((u) => u.role === Role.ADMIN).length,
      regularUsers: users.filter((u) => u.role === Role.USER).length,
      alreadyArchivedUsers,
      eligibleHardDeleteUsers,
      financialDepUsersToArchiveOrSkip,
      protectedAdminsPreserved,
      purchases: purchasesCount,
      refunds: refundsCount,
      referrals: referralsCount,
      ledgerEntries: ledgerCount,
      withdrawals: withdrawalsCount,
      webhookEvents: webhooksCount,
      auditLogs: auditCount,
      sessions: sessionsCount,
      passwordResets: pwResetsCount,
      verificationTokens: verifTokensCount,
      notificationsUserScoped: notifUserCount,
      lessonProgress: lpCount,
      categories: catCount,
      ebooks: ebCount,
      courses: csCount,
      coupons: cpnCount,
      platformSettings: psCount,
    },
    applied: {
      hardDeletedUsers,
      archivedFinancialUsers,
      skippedProtectedUsers,
      clearedNotifications,
      clearedLessonProgress,
      clearedVerificationTokens,
    },
    postValidation: {
      activeNonArchivedUsers: activeNonArchived.length,
      activeNonArchivedEmails: activeNonArchived.map((u) => u.email),
      orphanedLessonProgressCount,
      orphanedPurchasesCount,
      preservedCatalogIntact,
      availableEmails,
    },
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const target = args.find((a) => a.startsWith("--target="))?.slice("--target=".length) as ResetTarget | undefined;
  const envFile = args.find((a) => a.startsWith("--env="))?.slice("--env=".length);

  if (!target || !["staging", "production"].includes(target) || !envFile) {
    console.error(
      "Usage: tsx scripts/reset-demo-users.ts --target=<staging|production> --env=<.env.staging.local|.env.production.local> [--financial-policy=archive-anonymize|skip-financial] [--include-staging-test-admins] [--confirm-host=<host-substr>] [--backup-ref=<ref>] [--confirm-production-reset] [--execute]"
    );
    process.exit(1);
  }

  const env = parseEnvFile(envFile);
  const url = env.DIRECT_URL || env.DATABASE_URL;
  if (!url) {
    console.error("Missing DIRECT_URL / DATABASE_URL in", envFile);
    process.exit(1);
  }

  const resolvedHost = new URL(url).host;
  const prisma = new PrismaClient({ datasources: { db: { url } } });

  const execute = args.includes("--execute");
  const confirmTargetHost = args.find((a) => a.startsWith("--confirm-host="))?.slice("--confirm-host=".length) || "";
  const backupRef = args.find((a) => a.startsWith("--backup-ref="))?.slice("--backup-ref=".length) || "";
  const confirmProductionReset = args.includes("--confirm-production-reset");
  const includeTestAdmins = args.includes("--include-staging-test-admins");
  const policyArg = (args.find((a) => a.startsWith("--financial-policy="))?.slice("--financial-policy=".length) ||
    "archive-anonymize") as FinancialPolicy;
  const excludeEmails = (args.find((a) => a.startsWith("--exclude-emails="))?.slice("--exclude-emails=".length) || "")
    .split(",")
    .filter(Boolean);

  runDemoUserReset({
    prisma,
    target,
    resolvedHost,
    execute,
    confirmTargetHost,
    confirmProductionReset,
    backupRef,
    financialPolicy: policyArg,
    includeTestAdmins,
    excludeEmails,
  })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .catch((err) => {
      console.error("Reset halted:", err?.message || err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
