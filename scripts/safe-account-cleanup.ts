/**
 * TradeGin — Safe Allowlist-Based Account Cleanup & Email Release Utility
 *
 * SAFETY INVARIANTS:
 * 1. Dry-run by default (--execute required to mutate).
 * 2. Strict non-empty allowlist required (--allowlist-ids=... or --allowlist-emails=...).
 *    Never runs against all users or pattern-based bulk wildcards.
 * 3. Protects ADMIN accounts unconditionally (refuses deletion or archival of Role.ADMIN).
 * 4. Mode "delete-disposable" (default) refuses ANY account with purchases, refunds, coupons,
 *    referrals, referees, ledger entries, withdrawals, audit logs, lesson progress, or OAuth links.
 * 5. Mode "archive-release" preserves User.id and all financial/audit rows untouched while tombstoning
 *    the email and clearing login credentials/sessions/tokens so the email can be freshly registered.
 *    Requires explicit --owner-proof="<ticket/confirmation>" authorization note.
 * 6. Production target (ep-wispy-mouse-aoy7hklb) is blocked unless --confirm-production is passed.
 * 7. Never resets passwords on live accounts, never reuses User IDs, never prints secrets/hashes.
 */

import fs from "fs";
import path from "path";
import { PrismaClient, Role } from "@prisma/client";

export type CleanupMode = "delete-disposable" | "archive-release";

export interface CleanupTargetSummary {
  id: string;
  email: string;
  role: Role;
  financialBlockers: string[];
  nonFinancialDeps: string[];
  actionPlanned: string;
}

export interface CleanupRunOptions {
  prisma: PrismaClient;
  targetHost: string;
  allowlistIds?: string[];
  allowlistEmails?: string[];
  mode?: CleanupMode;
  execute?: boolean;
  confirmProduction?: boolean;
  ownerProof?: string;
}

function parseEnvFile(relativePath: string): Record<string, string> {
  const full = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(full)) {
    throw new Error(`Configured env file not found: ${relativePath}`);
  }
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) {
      out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  return out;
}

export async function runSafeAccountCleanup(opts: CleanupRunOptions): Promise<{
  mode: CleanupMode;
  dryRun: boolean;
  targets: CleanupTargetSummary[];
  appliedCount: number;
  skippedCount: number;
}> {
  const {
    prisma,
    targetHost,
    allowlistIds = [],
    allowlistEmails = [],
    mode = "delete-disposable",
    execute = false,
    confirmProduction = false,
    ownerProof = "",
  } = opts;

  const cleanIds = Array.from(new Set(allowlistIds.map((s) => s.trim()).filter(Boolean)));
  const cleanEmails = Array.from(new Set(allowlistEmails.map((s) => s.trim().toLowerCase()).filter(Boolean)));

  if (cleanIds.length === 0 && cleanEmails.length === 0) {
    throw new Error("SAFETY ABORT: Explicit non-empty --allowlist-ids or --allowlist-emails is required.");
  }

  const isProdHost = targetHost.includes("ep-wispy-mouse-aoy7hklb") || targetHost.toLowerCase().includes("prod");
  if (execute && isProdHost && !confirmProduction) {
    throw new Error("SAFETY ABORT: Executing against production requires explicit --confirm-production authorization.");
  }

  if (execute && ownerProof.trim().length < 6) {
    throw new Error("SAFETY ABORT: --owner-proof=<ownership/authorization reference> (>= 6 chars) is required for --execute.");
  }

  const orClauses: any[] = [];
  if (cleanIds.length > 0) orClauses.push({ id: { in: cleanIds } });
  for (const em of cleanEmails) {
    orClauses.push({ email: { equals: em, mode: "insensitive" } });
  }

  const matchedUsers = await prisma.user.findMany({
    where: { OR: orClauses },
    select: {
      id: true,
      email: true,
      role: true,
      referredById: true,
      _count: {
        select: {
          referees: true,
          accounts: true,
          sessions: true,
          purchases: true,
          couponUsages: true,
          ledgerEntries: true,
          withdrawals: true,
          notifications: true,
          referralsMade: true,
          passwordResets: true,
          auditLogs: true,
        },
      },
      referralReceived: { select: { id: true } },
    },
  });

  const targets: CleanupTargetSummary[] = [];
  let appliedCount = 0;
  let skippedCount = 0;

  for (const user of matchedUsers) {
    const lessonProgressCount = await prisma.lessonProgress.count({ where: { userId: user.id } });
    const financialBlockers: string[] = [];

    if (user._count.purchases > 0) financialBlockers.push(`purchases=${user._count.purchases}`);
    if (user._count.couponUsages > 0) financialBlockers.push(`couponUsages=${user._count.couponUsages}`);
    if (user._count.ledgerEntries > 0) financialBlockers.push(`ledgerEntries=${user._count.ledgerEntries}`);
    if (user._count.withdrawals > 0) financialBlockers.push(`withdrawals=${user._count.withdrawals}`);
    if (user._count.referralsMade > 0) financialBlockers.push(`referralsMade=${user._count.referralsMade}`);
    if (user.referralReceived) financialBlockers.push(`referralReceived=1`);
    if (user._count.referees > 0) financialBlockers.push(`referees=${user._count.referees}`);
    if (user.referredById) financialBlockers.push(`referredById=${user.referredById}`);
    if (user._count.auditLogs > 0) financialBlockers.push(`auditLogs=${user._count.auditLogs}`);

    const nonFinancialDeps: string[] = [];
    if (lessonProgressCount > 0) nonFinancialDeps.push(`lessonProgress=${lessonProgressCount}`);
    if (user._count.accounts > 0) nonFinancialDeps.push(`oauthAccounts=${user._count.accounts}`);
    if (user._count.sessions > 0) nonFinancialDeps.push(`sessions=${user._count.sessions}`);
    if (user._count.notifications > 0) nonFinancialDeps.push(`notifications=${user._count.notifications}`);
    if (user._count.passwordResets > 0) nonFinancialDeps.push(`passwordResets=${user._count.passwordResets}`);

    if (user.role === Role.ADMIN) {
      targets.push({
        id: user.id,
        email: user.email,
        role: user.role,
        financialBlockers: [...financialBlockers, "ROLE_ADMIN_PROTECTED"],
        nonFinancialDeps,
        actionPlanned: "BLOCKED (ADMIN account protected)",
      });
      skippedCount++;
      continue;
    }

    if (mode === "delete-disposable") {
      if (financialBlockers.length > 0 || lessonProgressCount > 0 || user._count.accounts > 0) {
        const blockers = [...financialBlockers];
        if (lessonProgressCount > 0) blockers.push(`lessonProgress=${lessonProgressCount}`);
        if (user._count.accounts > 0) blockers.push(`oauthAccounts=${user._count.accounts}`);
        targets.push({
          id: user.id,
          email: user.email,
          role: user.role,
          financialBlockers: blockers,
          nonFinancialDeps,
          actionPlanned: "BLOCKED_FOR_DELETE (Requires archive-release or account recovery)",
        });
        skippedCount++;
        continue;
      }

      targets.push({
        id: user.id,
        email: user.email,
        role: user.role,
        financialBlockers,
        nonFinancialDeps,
        actionPlanned: execute ? "DELETE_DISPOSABLE" : "DRY_RUN: WOULD_DELETE_DISPOSABLE",
      });

      if (execute) {
        const emailDomain = user.email.split("@")[1] || "unknown";
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;

          // Re-verify zero financial blockers under exclusive lock
          const [pCount, lCount, wCount, rCount, aCount] = await Promise.all([
            tx.purchase.count({ where: { userId: user.id } }),
            tx.earningsLedger.count({ where: { userId: user.id } }),
            tx.withdrawal.count({ where: { userId: user.id } }),
            tx.referral.count({ where: { OR: [{ referrerId: user.id }, { referredUserId: user.id }] } }),
            tx.auditLog.count({ where: { userId: user.id } }),
          ]);
          if (pCount + lCount + wCount + rCount + aCount > 0) {
            throw new Error(`SAFETY ABORT: Account ${user.id} gained protected records during cleanup.`);
          }

          await tx.verificationToken.deleteMany({
            where: { identifier: { equals: user.email, mode: "insensitive" } },
          });
          await tx.lessonProgress.deleteMany({ where: { userId: user.id } });
          await tx.auditLog.create({
            data: {
              userId: null,
              action: "DISPOSABLE_ACCOUNT_DELETED",
              entityType: "User",
              entityId: user.id,
              metadata: JSON.stringify({
                emailDomain,
                targetHost,
                ownerProof,
                deletedAt: new Date().toISOString(),
              }),
            },
          });
          await tx.user.delete({ where: { id: user.id } });
        });
        appliedCount++;
      }
    } else {
      // mode === "archive-release": tombstones email & disables login while preserving User.id and financial trail
      if (user.email.endsWith("@released.tradegin.invalid")) {
        targets.push({
          id: user.id,
          email: user.email,
          role: user.role,
          financialBlockers,
          nonFinancialDeps,
          actionPlanned: "SKIPPED (Already archived)",
        });
        skippedCount++;
        continue;
      }

      const archivedEmail = `archived+${user.id}+${Date.now()}@released.tradegin.invalid`;
      targets.push({
        id: user.id,
        email: user.email,
        role: user.role,
        financialBlockers,
        nonFinancialDeps,
        actionPlanned: execute ? `ARCHIVE_EMAIL -> ${archivedEmail}` : `DRY_RUN: WOULD_ARCHIVE -> ${archivedEmail}`,
      });

      if (execute) {
        const emailDomain = user.email.split("@")[1] || "unknown";
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
          await tx.session.deleteMany({ where: { userId: user.id } });
          await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
          await tx.verificationToken.deleteMany({
            where: { identifier: { equals: user.email, mode: "insensitive" } },
          });
          await tx.user.update({
            where: { id: user.id },
            data: {
              email: archivedEmail,
              passwordHash: null,
            },
          });
          await tx.auditLog.create({
            data: {
              userId: user.id,
              action: "ACCOUNT_EMAIL_RELEASED_ARCHIVE",
              entityType: "User",
              entityId: user.id,
              metadata: JSON.stringify({
                previousEmailDomain: emailDomain,
                archivedEmail,
                targetHost,
                ownerProof,
              }),
            },
          });
        });
        appliedCount++;
      }
    }
  }

  return {
    mode,
    dryRun: !execute,
    targets,
    appliedCount,
    skippedCount,
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const envArg = args.find((a) => a.startsWith("--env="))?.slice("--env=".length);
  if (!envArg) {
    console.error("Usage: tsx scripts/safe-account-cleanup.ts --env=.env.staging.local [--allowlist-ids=...] [--allowlist-emails=...] [--mode=delete-disposable|archive-release] [--owner-proof=...] [--execute]");
    process.exit(1);
  }
  const env = parseEnvFile(envArg);
  const url = env.DIRECT_URL || env.DATABASE_URL;
  if (!url) {
    console.error("Missing DIRECT_URL / DATABASE_URL");
    process.exit(1);
  }
  const host = new URL(url).host;
  const prisma = new PrismaClient({ datasources: { db: { url } } });

  const ids = (args.find((a) => a.startsWith("--allowlist-ids="))?.slice("--allowlist-ids=".length) || "")
    .split(",")
    .filter(Boolean);
  const emails = (args.find((a) => a.startsWith("--allowlist-emails="))?.slice("--allowlist-emails=".length) || "")
    .split(",")
    .filter(Boolean);
  const modeArg = (args.find((a) => a.startsWith("--mode="))?.slice("--mode=".length) || "delete-disposable") as CleanupMode;
  const ownerProof = args.find((a) => a.startsWith("--owner-proof="))?.slice("--owner-proof=".length) || "";
  const execute = args.includes("--execute");
  const confirmProduction = args.includes("--confirm-production");

  runSafeAccountCleanup({
    prisma,
    targetHost: host,
    allowlistIds: ids,
    allowlistEmails: emails,
    mode: modeArg,
    execute,
    confirmProduction,
    ownerProof,
  })
    .then((res) => {
      console.log(JSON.stringify({ host, ...res }, null, 2));
    })
    .catch((err) => {
      console.error("Cleanup error:", err?.message || err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
