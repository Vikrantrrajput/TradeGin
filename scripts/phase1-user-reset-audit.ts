/**
 * TradeGin — Complete Read-Only Phase 1 Inventory (Staging & Production)
 *
 * Strictly read-only inspection across all tables, user dependencies, payment/webhook
 * records, and catalog preservation counts. Never modifies data or exposes secrets/hashes.
 */

import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

function parseEnvFile(relativePath: string): Record<string, string> {
  const full = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(full)) throw new Error(`Env file not found: ${relativePath}`);
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

function classifyPaymentId(id: string | null): string {
  if (!id) return "none";
  if (id.includes("_sim_") || id.includes("sim") || id.includes("e2e") || id.includes("test") || id.includes("stage") || id.includes("tg_int")) {
    return "synthetic_test_id";
  }
  if (id.startsWith("pay_") || id.startsWith("order_")) {
    return "razorpay_gateway_id";
  }
  return "other";
}

async function auditDb(label: "STAGING" | "PRODUCTION", envFile: string, expectedHost: string) {
  const env = parseEnvFile(envFile);
  const url = env.DIRECT_URL || env.DATABASE_URL;
  if (!url) throw new Error(`Missing connection URL in ${envFile}`);
  const host = new URL(url).host;
  if (!host.includes(expectedHost)) {
    throw new Error(`SAFETY ABORT: ${envFile} host ${host} does not match ${expectedHost}`);
  }

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const dbIdentity = await prisma.$queryRawUnsafe<{ current_database: string; current_user: string }[]>(
      "SELECT current_database(), current_user"
    );

    const [
      users,
      nonNullPasswordHashes,
      orphanPurchases,
      orphanReferrals,
      orphanLedger,
      orphanWithdrawals,
      orphanLessonProgress,
      accounts,
      sessions,
      verifTokens,
      pwResets,
      purchases,
      refunds,
      couponUsages,
      referrals,
      ledgerEntries,
      withdrawals,
      notifications,
      auditLogs,
      lessonProgress,
      webhookEvents,
      categories,
      ebooks,
      courses,
      lessons,
      coupons,
      strategies,
      articles,
      platformSettings,
      referralEligibility,
    ] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, email: true, role: true, createdAt: true, emailVerified: true },
      }),
      prisma.user.count({ where: { passwordHash: { not: null } } }),
      prisma.$queryRawUnsafe<{ c: number }[]>(
        'SELECT count(*)::int AS c FROM "Purchase" pu LEFT JOIN "User" u ON pu."userId" = u.id WHERE u.id IS NULL'
      ),
      prisma.$queryRawUnsafe<{ c: number }[]>(
        'SELECT count(*)::int AS c FROM "Referral" r LEFT JOIN "User" u1 ON r."referrerId" = u1.id LEFT JOIN "User" u2 ON r."referredUserId" = u2.id WHERE u1.id IS NULL OR u2.id IS NULL'
      ),
      prisma.$queryRawUnsafe<{ c: number }[]>(
        'SELECT count(*)::int AS c FROM "EarningsLedger" l LEFT JOIN "User" u ON l."userId" = u.id WHERE u.id IS NULL'
      ),
      prisma.$queryRawUnsafe<{ c: number }[]>(
        'SELECT count(*)::int AS c FROM "Withdrawal" w LEFT JOIN "User" u ON w."userId" = u.id WHERE u.id IS NULL'
      ),
      prisma.$queryRawUnsafe<{ c: number }[]>(
        'SELECT count(*)::int AS c FROM "LessonProgress" lp LEFT JOIN "User" u ON lp."userId" = u.id WHERE u.id IS NULL'
      ),
      prisma.account.count(),
      prisma.session.count(),
      prisma.verificationToken.count(),
      prisma.passwordResetToken.count(),
      prisma.purchase.findMany({
        select: {
          id: true,
          userId: true,
          productType: true,
          finalPrice: true,
          refundedAmount: true,
          paymentStatus: true,
          razorpayOrderId: true,
          razorpayPaymentId: true,
          stripePaymentId: true,
          couponCode: true,
          createdAt: true,
        },
      }),
      prisma.refundRecord.findMany({
        select: { id: true, purchaseId: true, razorpayRefundId: true, amount: true, status: true, createdAt: true },
      }),
      prisma.couponUsage.count(),
      prisma.referral.findMany({ select: { id: true, status: true, rewardAmount: true } }),
      prisma.earningsLedger.findMany({ select: { id: true, type: true, amount: true, description: true } }),
      prisma.withdrawal.findMany({ select: { id: true, status: true, amount: true } }),
      prisma.notification.findMany({ select: { id: true, userId: true } }),
      prisma.auditLog.findMany({ select: { id: true, userId: true, action: true, entityType: true } }),
      prisma.lessonProgress.count(),
      prisma.webhookEvent.findMany({ select: { id: true, provider: true, eventType: true, status: true } }),
      prisma.category.count(),
      prisma.ebook.count(),
      prisma.course.count(),
      prisma.courseLesson.count(),
      prisma.coupon.findMany({ select: { code: true, usageCount: true, usageLimit: true, active: true } }),
      prisma.strategy.count(),
      prisma.article.count(),
      prisma.platformSetting.findMany({ select: { key: true, value: true } }),
      prisma.referralEligibility.count(),
    ]);

    const emailCheckTargets = ["omkarshihare942@gmail.com", "vikrantr1026@gmail.com"];
    const targetEmailPresence = emailCheckTargets.map((em) => ({
      email: em,
      exists: users.some((u) => u.email.toLowerCase().trim() === em),
    }));

    const purchaseBreakdown = {
      total: purchases.length,
      byStatus: {} as Record<string, number>,
      razorpayOrderIdTypes: {} as Record<string, number>,
      razorpayPaymentIdTypes: {} as Record<string, number>,
      gatewayPaidSamples: purchases
        .filter((p) => p.paymentStatus === "PAID" && p.razorpayPaymentId && classifyPaymentId(p.razorpayPaymentId) === "razorpay_gateway_id")
        .map((p) => ({
          id: p.id,
          finalPrice: Number(p.finalPrice),
          razorpayOrderIdPrefix: p.razorpayOrderId ? p.razorpayOrderId.slice(0, 14) + "..." : null,
          razorpayPaymentIdPrefix: p.razorpayPaymentId ? p.razorpayPaymentId.slice(0, 14) + "..." : null,
          createdAt: p.createdAt.toISOString(),
        })),
    };

    for (const p of purchases) {
      purchaseBreakdown.byStatus[p.paymentStatus] = (purchaseBreakdown.byStatus[p.paymentStatus] ?? 0) + 1;
      const oType = classifyPaymentId(p.razorpayOrderId);
      const pType = classifyPaymentId(p.razorpayPaymentId);
      purchaseBreakdown.razorpayOrderIdTypes[oType] = (purchaseBreakdown.razorpayOrderIdTypes[oType] ?? 0) + 1;
      purchaseBreakdown.razorpayPaymentIdTypes[pType] = (purchaseBreakdown.razorpayPaymentIdTypes[pType] ?? 0) + 1;
    }

    const withdrawalBreakdown: Record<string, number> = {};
    for (const w of withdrawals) {
      withdrawalBreakdown[w.status] = (withdrawalBreakdown[w.status] ?? 0) + 1;
    }

    const referralBreakdown: Record<string, number> = {};
    for (const r of referrals) {
      referralBreakdown[r.status] = (referralBreakdown[r.status] ?? 0) + 1;
    }

    const ledgerBreakdown: Record<string, { count: number; sum: number }> = {};
    for (const l of ledgerEntries) {
      if (!ledgerBreakdown[l.type]) ledgerBreakdown[l.type] = { count: 0, sum: 0 };
      ledgerBreakdown[l.type].count++;
      ledgerBreakdown[l.type].sum = Number((ledgerBreakdown[l.type].sum + Number(l.amount)).toFixed(2));
    }

    console.log(`\n==================== ${label} ====================`);
    console.log(
      JSON.stringify(
        {
          verifiedHost: host,
          dbIdentity: dbIdentity[0],
          targetAdminEmailCheck: targetEmailPresence,
          users: {
            total: users.length,
            activeNonArchived: users.filter((u) => !u.email.endsWith(".invalid")).length,
            archivedTombstones: users.filter((u) => u.email.endsWith(".invalid")).length,
            nonNullPasswordHashes,
            admins: users.filter((u) => u.role === "ADMIN").map((u) => ({ id: u.id, email: u.email, createdAt: u.createdAt.toISOString() })),
            regularUsers: users.filter((u) => u.role === "USER").length,
          },
          orphanChecks: {
            orphanPurchases: orphanPurchases[0]?.c ?? -1,
            orphanReferrals: orphanReferrals[0]?.c ?? -1,
            orphanLedger: orphanLedger[0]?.c ?? -1,
            orphanWithdrawals: orphanWithdrawals[0]?.c ?? -1,
            orphanLessonProgress: orphanLessonProgress[0]?.c ?? -1,
          },
          userOwnedOrLinkedCounts: {
            Account: accounts,
            Session: sessions,
            VerificationToken: verifTokens,
            PasswordResetToken: pwResets,
            Purchase: purchaseBreakdown,
            RefundRecord: { total: refunds.length },
            CouponUsage: couponUsages,
            Referral: { total: referrals.length, byStatus: referralBreakdown },
            EarningsLedger: { total: ledgerEntries.length, byType: ledgerBreakdown },
            Withdrawal: { total: withdrawals.length, byStatus: withdrawalBreakdown },
            Notification: {
              total: notifications.length,
              userScoped: notifications.filter((n) => n.userId !== null).length,
              globalBroadcast: notifications.filter((n) => n.userId === null).length,
            },
            AuditLog: {
              total: auditLogs.length,
              withUserId: auditLogs.filter((a) => a.userId !== null).length,
              actions: Array.from(new Set(auditLogs.map((a) => a.action))),
            },
            LessonProgress: lessonProgress,
            WebhookEvent: {
              total: webhookEvents.length,
              byEvent: webhookEvents.reduce((acc, w) => {
                acc[`${w.provider}:${w.eventType}:${w.status}`] = (acc[`${w.provider}:${w.eventType}:${w.status}`] ?? 0) + 1;
                return acc;
              }, {} as Record<string, number>),
            },
          },
          preservedCatalogAndConfigCounts: {
            Category: categories,
            Ebook: ebooks,
            Course: courses,
            CourseLesson: lessons,
            Coupon: coupons,
            Strategy: strategies,
            Article: articles,
            PlatformSetting: platformSettings.map((s) => ({ key: s.key, value: s.value })),
            ReferralEligibility: referralEligibility,
          },
        },
        null,
        2
      )
    );
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  await auditDb("STAGING", ".env.staging.local", "ep-wandering-wildflower-az92prx9");
  await auditDb("PRODUCTION", ".env.production.local", "ep-wispy-mouse-aoy7hklb");
}

main().catch((err) => {
  console.error("Phase 1 audit error:", err?.message || err);
  process.exit(1);
});
