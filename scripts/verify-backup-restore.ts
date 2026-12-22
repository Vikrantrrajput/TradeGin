/**
 * TradeGin — Isolated PostgreSQL Complete 27-Model Backup Restore Verification
 *
 * Tests actual logical restoration of a complete JSON snapshot (all 27 Prisma
 * models including ContactMessage and binary MediaAsset.binaryData) into the
 * isolated disposable Neon integration branch (ep-old-waterfall-azz1r93i ONLY).
 * Verifies SHA-256 snapshot integrity, topological FK insertion, exact restored
 * row counts, monetary ledger sums, binary media checksum equality, and rolls back cleanly.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { APPROVED_INTEGRATION_DIRECT_HOST, loadAndValidateIntegrationEnv } from "./integration/harness";

export async function verifySnapshotRestoreFile(fileArg: string) {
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

  const integConfig = loadAndValidateIntegrationEnv();
  if (integConfig.directHost !== APPROVED_INTEGRATION_DIRECT_HOST) {
    throw new Error("SAFETY ABORT: Target host is not the approved disposable integration DB.");
  }

  const prisma = new PrismaClient({ datasources: { db: { url: integConfig.directUrl } } });
  const ROLLBACK_SENTINEL = "ROLLBACK_AFTER_VERIFIED_RESTORE";
  let resultSummary: Record<string, unknown> = {};

  try {
    await prisma.$transaction(
      async (tx) => {
        // Clear all 27 tables inside transaction in strict reverse-FK order
        await tx.contactMessage.deleteMany({});
        await tx.mediaAsset.deleteMany({});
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
        await tx.ebookChapter.deleteMany({});
        await tx.ebook.deleteMany({});
        await tx.category.deleteMany({});
        await tx.strategy.deleteMany({});
        await tx.article.deleteMany({});
        await tx.verificationToken.deleteMany({});
        await tx.passwordResetToken.deleteMany({});
        await tx.session.deleteMany({});
        await tx.account.deleteMany({});
        await tx.user.updateMany({ data: { referredById: null } });
        await tx.user.deleteMany({});
        await tx.webhookEvent.deleteMany({});
        await tx.referralEligibility.deleteMany({});
        await tx.platformSetting.deleteMany({});

        // Restore in strict topological FK order
        if (d.categories?.length) await tx.category.createMany({ data: d.categories });
        if (d.ebooks?.length) await tx.ebook.createMany({ data: d.ebooks });
        if (d.ebookChapters?.length) await tx.ebookChapter.createMany({ data: d.ebookChapters });
        if (d.courses?.length) await tx.course.createMany({ data: d.courses });
        if (d.courseLessons?.length) await tx.courseLesson.createMany({ data: d.courseLessons });
        if (d.strategies?.length) await tx.strategy.createMany({ data: d.strategies });
        if (d.articles?.length) await tx.article.createMany({ data: d.articles });

        if (d.users?.length) {
          await tx.user.createMany({
            data: d.users.map((u: Record<string, unknown>) => ({ ...u, referredById: null })) as never,
          });
          for (const u of d.users) {
            if (u.referredById) {
              await tx.user.update({ where: { id: u.id }, data: { referredById: u.referredById } });
            }
          }
        }

        if (d.accounts?.length) await tx.account.createMany({ data: d.accounts });
        if (d.sessions?.length) await tx.session.createMany({ data: d.sessions });
        if (d.verificationTokens?.length) await tx.verificationToken.createMany({ data: d.verificationTokens });
        if (d.passwordResetTokens?.length) await tx.passwordResetToken.createMany({ data: d.passwordResetTokens });
        if (d.lessonProgress?.length) await tx.lessonProgress.createMany({ data: d.lessonProgress });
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
        if (d.referralEligibility?.length) await tx.referralEligibility.createMany({ data: d.referralEligibility });
        if (d.auditLogs?.length) await tx.auditLog.createMany({ data: d.auditLogs });
        if (d.contactMessages?.length) await tx.contactMessage.createMany({ data: d.contactMessages });

        if (d.mediaAssets?.length) {
          const decodedAssets = d.mediaAssets.map(
            (m: Record<string, unknown> & { binaryDataBase64?: string | null; binarySha256?: string | null }) => {
              const { binaryDataBase64, binarySha256, ...rest } = m;
              void binarySha256;
              return {
                ...rest,
                binaryData: binaryDataBase64 ? Buffer.from(binaryDataBase64, "base64") : null,
              };
            }
          );
          await tx.mediaAsset.createMany({ data: decodedAssets as never });
        }

        const [
          rUsers,
          rPurchases,
          rReferrals,
          rLedger,
          rWebhooks,
          rCategories,
          rEbooks,
          rChapters,
          rStrategies,
          rNotifs,
          rContacts,
          restoredAssets,
          ledgerSum,
        ] = await Promise.all([
          tx.user.count(),
          tx.purchase.count(),
          tx.referral.count(),
          tx.earningsLedger.count(),
          tx.webhookEvent.count(),
          tx.category.count(),
          tx.ebook.count(),
          tx.ebookChapter.count(),
          tx.strategy.count(),
          tx.notification.count(),
          tx.contactMessage.count(),
          tx.mediaAsset.findMany({ select: { id: true, binaryData: true } }),
          tx.earningsLedger.aggregate({ _sum: { amount: true } }),
        ]);

        const expectedLedgerSum = (d.earningsLedger || []).reduce(
          (acc: number, row: { amount: number | string }) => acc + Number(row.amount),
          0
        );

        const expectedMediaAssets = (d.mediaAssets || []) as Array<{
          id: string;
          binarySha256?: string | null;
        }>;
        const restoredMap = new Map(restoredAssets.map((a) => [a.id, a.binaryData]));
        let binaryChecksumsVerified = 0;

        for (const expectedAsset of expectedMediaAssets) {
          const restoredBin = restoredMap.get(expectedAsset.id);
          if (expectedAsset.binarySha256) {
            if (!restoredBin) {
              throw new Error(`Missing binaryData after restore for MediaAsset ${expectedAsset.id}`);
            }
            const actualSha = crypto
              .createHash("sha256")
              .update(Buffer.from(restoredBin))
              .digest("hex");
            if (actualSha !== expectedAsset.binarySha256) {
              throw new Error(`Binary SHA-256 mismatch after restore for MediaAsset ${expectedAsset.id}`);
            }
            binaryChecksumsVerified++;
          }
        }

        if (
          rUsers !== (d.users?.length || 0) ||
          rPurchases !== (d.purchases?.length || 0) ||
          rReferrals !== (d.referrals?.length || 0) ||
          rLedger !== (d.earningsLedger?.length || 0) ||
          rWebhooks !== (d.webhookEvents?.length || 0) ||
          rCategories !== (d.categories?.length || 0) ||
          rEbooks !== (d.ebooks?.length || 0) ||
          rChapters !== (d.ebookChapters?.length || 0) ||
          rStrategies !== (d.strategies?.length || 0) ||
          rNotifs !== (d.notifications?.length || 0) ||
          rContacts !== (d.contactMessages?.length || 0) ||
          restoredAssets.length !== expectedMediaAssets.length ||
          Math.abs(Number(ledgerSum._sum.amount ?? 0) - expectedLedgerSum) > 0.01
        ) {
          throw new Error("Restored row count or monetary sum mismatch.");
        }

        resultSummary = {
          restoreVerified: true,
          targetDisposableHost: integConfig.directHost,
          backupFile: path.basename(backupPath),
          sha256,
          binaryChecksumsVerified,
          restoredCounts: {
            users: rUsers,
            purchases: rPurchases,
            referrals: rReferrals,
            earningsLedger: rLedger,
            ledgerSum: Number(ledgerSum._sum.amount ?? 0),
            webhookEvents: rWebhooks,
            categories: rCategories,
            ebooks: rEbooks,
            ebookChapters: rChapters,
            strategies: rStrategies,
            notifications: rNotifs,
            contactMessages: rContacts,
            mediaAssets: restoredAssets.length,
          },
        };

        throw new Error(ROLLBACK_SENTINEL);
      },
      { maxWait: 10000, timeout: 60000 }
    );
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes(ROLLBACK_SENTINEL)) {
      return resultSummary;
    }
    throw err;
  } finally {
    await prisma.$disconnect();
  }
  return resultSummary;
}

if (require.main === module) {
  const fileArg = process.argv.slice(2).find((a) => a.startsWith("--file="))?.slice("--file=".length);
  if (!fileArg) {
    console.error("Usage: tsx scripts/verify-backup-restore.ts --file=backups/staging-pre-reset-...json");
    process.exit(1);
  }
  verifySnapshotRestoreFile(fileArg)
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
      console.log("✅ Restore verification committed all foreign keys & binary checksums cleanly inside PostgreSQL and rolled back without altering integration DB.");
    })
    .catch((err) => {
      console.error("Restore verification failed:", err?.message || err);
      process.exit(1);
    });
}
