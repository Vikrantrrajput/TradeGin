/**
 * TradeGin — Read-Only Account & Dependency Audit Script
 *
 * Inspects staging OR production PostgreSQL in strictly read-only mode.
 * Never mutates data, never logs connection URLs, password hashes, tokens, or payment secrets.
 */

import fs from "fs";
import path from "path";
import { PrismaClient, Role, PaymentStatus } from "@prisma/client";

function parseEnvFile(relativePath: string): Record<string, string> {
  const full = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(full)) {
    throw new Error(`Env file not found: ${relativePath}`);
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

type Classification = "A_DISPOSABLE" | "B_FINANCIAL_OR_DEP" | "C_ADMIN_PROTECTED" | "D_UNCERTAIN";

async function auditEnvironment(label: "STAGING" | "PRODUCTION", envFile: string, expectedHostPart: string) {
  const env = parseEnvFile(envFile);
  const urlStr = env.DIRECT_URL || env.DATABASE_URL;
  if (!urlStr) throw new Error(`Missing DIRECT_URL / DATABASE_URL in ${envFile}`);

  const parsedUrl = new URL(urlStr);
  if (!parsedUrl.host.includes(expectedHostPart)) {
    throw new Error(`SAFETY ABORT: ${envFile} host (${parsedUrl.host}) does not match expected ${expectedHostPart}`);
  }

  console.log(`\n=================================================================`);
  console.log(` ${label} READ-ONLY ACCOUNT AUDIT (Host: ${parsedUrl.host})`);
  console.log(`=================================================================`);

  const prisma = new PrismaClient({
    datasources: { db: { url: urlStr } },
  });

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        emailVerified: true,
        createdAt: true,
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
        purchases: {
          select: {
            id: true,
            productType: true,
            finalPrice: true,
            refundedAmount: true,
            paymentStatus: true,
            refunds: { select: { id: true } },
          },
        },
        ledgerEntries: {
          select: {
            type: true,
            amount: true,
          },
        },
        withdrawals: {
          select: {
            status: true,
            amount: true,
          },
        },
        referralReceived: {
          select: { id: true, status: true },
        },
      },
    });

    const lessonProgressCounts = await prisma.lessonProgress.groupBy({
      by: ["userId"],
      _count: { _all: true },
    });
    const lpMap = new Map(lessonProgressCounts.map((r) => [r.userId, r._count._all]));

    const verificationTokens = await prisma.verificationToken.findMany({
      select: { identifier: true },
    });
    const vtByEmail = new Map<string, number>();
    for (const vt of verificationTokens) {
      const k = vt.identifier.toLowerCase();
      vtByEmail.set(k, (vtByEmail.get(k) ?? 0) + 1);
    }

    // Check case-insensitive email duplicates
    const lowerGroups = new Map<string, string[]>();
    for (const u of users) {
      const low = u.email.toLowerCase().trim();
      const arr = lowerGroups.get(low) ?? [];
      arr.push(u.id);
      lowerGroups.set(low, arr);
    }
    const ciDuplicates = Array.from(lowerGroups.entries()).filter(([, ids]) => ids.length > 1);

    const summary = { A_DISPOSABLE: 0, B_FINANCIAL_OR_DEP: 0, C_ADMIN_PROTECTED: 0, D_UNCERTAIN: 0 };

    for (const u of users) {
      const paidPurchases = u.purchases.filter(
        (p) => p.paymentStatus === PaymentStatus.PAID || p.paymentStatus === PaymentStatus.PARTIALLY_REFUNDED || p.paymentStatus === PaymentStatus.REFUNDED
      ).length;
      const refundCount = u.purchases.reduce((acc, p) => acc + p.refunds.length, 0);
      const walletBalance = u.ledgerEntries.reduce((acc, l) => acc + Number(l.amount), 0);
      const lessonProgress = lpMap.get(u.id) ?? 0;
      const verifTokens = vtByEmail.get(u.email.toLowerCase()) ?? 0;

      const hasPurchases = u._count.purchases > 0;
      const hasReferrals = u._count.referralsMade > 0 || Boolean(u.referralReceived) || u._count.referees > 0 || Boolean(u.referredById);
      const hasLedgerOrWithdrawals = u._count.ledgerEntries > 0 || u._count.withdrawals > 0;
      const hasFinancialDeps = hasPurchases || refundCount > 0 || u._count.couponUsages > 0 || hasLedgerOrWithdrawals || hasReferrals;
      const hasOperationalLogs = u._count.auditLogs > 0;
      const hasOAuthAccounts = u._count.accounts > 0;

      let classification: Classification;
      if (u.role === Role.ADMIN) {
        classification = "C_ADMIN_PROTECTED";
      } else if (hasFinancialDeps || hasOperationalLogs) {
        classification = "B_FINANCIAL_OR_DEP";
      } else if (
        lessonProgress === 0 &&
        !hasOAuthAccounts &&
        u._count.sessions === 0 &&
        u._count.passwordResets === 0
      ) {
        classification = "A_DISPOSABLE";
      } else {
        // Non-financial user with active OAuth/session/course progress/reset history — review manually
        classification = lessonProgress > 0 || hasOAuthAccounts ? "D_UNCERTAIN" : "A_DISPOSABLE";
      }

      summary[classification]++;

      console.log(
        JSON.stringify({
          id: u.id,
          email: u.email,
          role: u.role,
          classification,
          createdAt: u.createdAt.toISOString(),
          emailVerified: u.emailVerified ? u.emailVerified.toISOString() : null,
          purchasesTotal: u._count.purchases,
          paidOrRefundedPurchases: paidPurchases,
          refundRecords: refundCount,
          couponUsages: u._count.couponUsages,
          referralsMade: u._count.referralsMade,
          hasReferralReceived: Boolean(u.referralReceived),
          referredById: u.referredById,
          refereesCount: u._count.referees,
          ledgerEntries: u._count.ledgerEntries,
          walletBalance: Number(walletBalance.toFixed(2)),
          withdrawals: u._count.withdrawals,
          lessonProgress,
          entitlementsEffective: paidPurchases,
          accounts: u._count.accounts,
          sessions: u._count.sessions,
          notifications: u._count.notifications,
          passwordResets: u._count.passwordResets,
          auditLogs: u._count.auditLogs,
          verificationTokens: verifTokens,
        })
      );
    }

    console.log(`\n${label} SUMMARY: totalUsers=${users.length}, A_DISPOSABLE=${summary.A_DISPOSABLE}, B_FINANCIAL=${summary.B_FINANCIAL_OR_DEP}, C_ADMIN=${summary.C_ADMIN_PROTECTED}, D_UNCERTAIN=${summary.D_UNCERTAIN}, caseInsensitiveDupGroups=${ciDuplicates.length}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  await auditEnvironment("STAGING", ".env.staging.local", "ep-wandering-wildflower-az92prx9");
  await auditEnvironment("PRODUCTION", ".env.production.local", "ep-wispy-mouse-aoy7hklb");
}

main().catch((err) => {
  console.error("Audit failed:", err?.message || err);
  process.exit(1);
});
