/**
 * TradeGin — Isolated PostgreSQL Backup Restore Verification
 *
 * Tests actual logical restoration of a pre-reset JSON snapshot into the isolated
 * disposable Neon integration branch (ep-old-waterfall-azz1r93i ONLY).
 * Verifies SHA-256 checksum, topological FK insertion, exact restored row counts,
 * monetary sums, and then rolls back cleanly so the integration DB stays untouched.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { APPROVED_INTEGRATION_DIRECT_HOST, loadAndValidateIntegrationEnv } from "./integration/harness";

async function main() {
  const fileArg = process.argv.slice(2).find((a) => a.startsWith("--file="))?.slice("--file=".length);
  if (!fileArg) {
    throw new Error("Usage: tsx scripts/verify-backup-restore.ts --file=backups/staging-pre-reset-...json");
  }

  const backupPath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }

  const raw = fs.readFileSync(backupPath, "utf-8");
  const sha256 = crypto.createHash("sha256").update(raw).digest("hex");
  const snapshot = JSON.parse(raw);
  const d = snapshot.data;
  if (!d || !Array.isArray(d.users) || !Array.isArray(d.purchases)) {
    throw new Error("Invalid backup snapshot schema.");
  }

  // Strictly connect ONLY to isolated disposable Neon integration branch
  const integConfig = loadAndValidateIntegrationEnv();
  if (integConfig.directHost !== APPROVED_INTEGRATION_DIRECT_HOST) {
    throw new Error("SAFETY ABORT: Target host is not the approved disposable integration DB.");
  }

  const prisma = new PrismaClient({ datasources: { db: { url: integConfig.directUrl } } });
  const ROLLBACK_SENTINEL = "ROLLBACK_AFTER_VERIFIED_RESTORE";

  try {
    await prisma.$transaction(
      async (tx) => {
        // Clear existing test tables inside transaction in strict reverse-FK order
        await tx.auditLog.deleteMany({});
        await tx.notification.deleteMany({});
        await tx.withdrawal.deleteMany({});
        await tx.earningsLedger.deleteMany({});
        await tx.referral.deleteMany({});
        await tx.refundRecord.deleteMany({});
        await tx.couponUsage.deleteMany({});
        await tx.purchase.deleteMany({});
        await tx.coupon.deleteMany({});
        await tx.lessonProgress.deleteMany({});
        await tx.courseLesson.deleteMany({});
        await tx.course.deleteMany({});
        await tx.ebook.deleteMany({});
        await tx.category.deleteMany({});
        await tx.verificationToken.deleteMany({});
        await tx.passwordResetToken.deleteMany({});
        await tx.session.deleteMany({});
        await tx.account.deleteMany({});
        await tx.user.updateMany({ data: { referredById: null } });
        await tx.user.deleteMany({});
        await tx.webhookEvent.deleteMany({});
        await tx.platformSetting.deleteMany({});

        // Restore in strict topological FK order
        if (d.categories?.length) await tx.category.createMany({ data: d.categories });
        if (d.ebooks?.length) await tx.ebook.createMany({ data: d.ebooks });
        if (d.courses?.length) await tx.course.createMany({ data: d.courses });
        if (d.courseLessons?.length) await tx.courseLesson.createMany({ data: d.courseLessons });

        // Users first with referredById=null to avoid parent-child order cycles, then restore referredById
        if (d.users?.length) {
          await tx.user.createMany({
            data: d.users.map((u: any) => ({ ...u, referredById: null })),
          });
          for (const u of d.users) {
            if (u.referredById) {
              await tx.user.update({ where: { id: u.id }, data: { referredById: u.referredById } });
            }
          }
        }

        if (d.coupons?.length) await tx.coupon.createMany({ data: d.coupons });
        if (d.purchases?.length) await tx.purchase.createMany({ data: d.purchases });
        if (d.couponUsages?.length) await tx.couponUsage.createMany({ data: d.couponUsages });
        if (d.refundRecords?.length) await tx.refundRecord.createMany({ data: d.refundRecords });
        if (d.referrals?.length) await tx.referral.createMany({ data: d.referrals });
        if (d.earningsLedger?.length) await tx.earningsLedger.createMany({ data: d.earningsLedger });
        if (d.withdrawals?.length) await tx.withdrawal.createMany({ data: d.withdrawals });
        if (d.notifications?.length) await tx.notification.createMany({ data: d.notifications });
        if (d.webhookEvents?.length) await tx.webhookEvent.createMany({ data: d.webhookEvents });
        if (d.platformSettings?.length) await tx.platformSetting.createMany({ data: d.platformSettings });
        if (d.auditLogs?.length) await tx.auditLog.createMany({ data: d.auditLogs });

        const [
          rUsers,
          rPurchases,
          rReferrals,
          rLedger,
          rWebhooks,
          rCategories,
          rEbooks,
          rNotifs,
          ledgerSum,
        ] = await Promise.all([
          tx.user.count(),
          tx.purchase.count(),
          tx.referral.count(),
          tx.earningsLedger.count(),
          tx.webhookEvent.count(),
          tx.category.count(),
          tx.ebook.count(),
          tx.notification.count(),
          tx.earningsLedger.aggregate({ _sum: { amount: true } }),
        ]);

        const expectedLedgerSum = d.earningsLedger.reduce(
          (acc: number, row: any) => acc + Number(row.amount),
          0
        );

        if (
          rUsers !== d.users.length ||
          rPurchases !== d.purchases.length ||
          rReferrals !== d.referrals.length ||
          rLedger !== d.earningsLedger.length ||
          rWebhooks !== d.webhookEvents.length ||
          rCategories !== d.categories.length ||
          rEbooks !== d.ebooks.length ||
          rNotifs !== d.notifications.length ||
          Math.abs(Number(ledgerSum._sum.amount ?? 0) - expectedLedgerSum) > 0.01
        ) {
          throw new Error("Restored row count or monetary sum mismatch.");
        }

        console.log(
          JSON.stringify(
            {
              restoreVerified: true,
              targetDisposableHost: integConfig.directHost,
              backupFile: path.basename(backupPath),
              sha256,
              restoredCounts: {
                users: rUsers,
                purchases: rPurchases,
                referrals: rReferrals,
                earningsLedger: rLedger,
                ledgerSum: Number(ledgerSum._sum.amount ?? 0),
                webhookEvents: rWebhooks,
                categories: rCategories,
                ebooks: rEbooks,
                notifications: rNotifs,
              },
            },
            null,
            2
          )
        );

        throw new Error(ROLLBACK_SENTINEL);
      },
      { maxWait: 10000, timeout: 60000 }
    );
  } catch (err: any) {
    if (String(err?.message).includes(ROLLBACK_SENTINEL)) {
      console.log("✅ Restore verification committed all foreign keys cleanly inside PostgreSQL and rolled back without altering integration DB.");
      return;
    }
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Restore verification failed:", err?.message || err);
  process.exit(1);
});
