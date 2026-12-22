/**
 * TradeGin — Verified Logical Pre-Reset Database Backup Utility
 *
 * Exports a full JSON snapshot of all Prisma tables + row counts + SHA-256 checksum
 * into backups/ (gitignored) prior to executing a demo user reset.
 * Never logs credentials or database URLs.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { TARGET_EXPECTED_HOSTS, ResetTarget } from "./reset-demo-users";

function parseEnvFile(relativePath: string): Record<string, string> {
  const full = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(full)) throw new Error(`Environment file not found: ${relativePath}`);
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

export async function createVerifiedBackup(
  target: ResetTarget | "integration",
  envFile: string
): Promise<{
  backupFile: string;
  sha256: string;
  counts: Record<string, number>;
}> {
  const env = parseEnvFile(envFile);
  const url = env.DIRECT_URL || env.DATABASE_URL;
  if (!url) throw new Error(`Missing DIRECT_URL / DATABASE_URL in ${envFile}`);
  const host = new URL(url).host;
  const expected =
    target === "integration"
      ? "ep-old-waterfall-azz1r93i"
      : TARGET_EXPECTED_HOSTS[target];
  if (!host.includes(expected)) {
    throw new Error(`SAFETY ABORT: ${envFile} host ${host} does not match expected ${expected}`);
  }

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const dbId = await prisma.$queryRawUnsafe<{ current_database: string }[]>(
      "SELECT current_database()"
    );

    const [
      users,
      accounts,
      sessions,
      verificationTokens,
      passwordResetTokens,
      categories,
      ebooks,
      ebookChapters,
      courses,
      courseLessons,
      lessonProgress,
      purchases,
      refundRecords,
      coupons,
      couponUsages,
      referrals,
      earningsLedger,
      withdrawals,
      notifications,
      platformSettings,
      referralEligibility,
      auditLogs,
      webhookEvents,
      strategies,
      articles,
      rawMediaAssets,
      contactMessages,
    ] = await Promise.all([
      prisma.user.findMany(),
      prisma.account.findMany(),
      prisma.session.findMany(),
      prisma.verificationToken.findMany(),
      prisma.passwordResetToken.findMany(),
      prisma.category.findMany(),
      prisma.ebook.findMany(),
      prisma.ebookChapter.findMany(),
      prisma.course.findMany(),
      prisma.courseLesson.findMany(),
      prisma.lessonProgress.findMany(),
      prisma.purchase.findMany(),
      prisma.refundRecord.findMany(),
      prisma.coupon.findMany(),
      prisma.couponUsage.findMany(),
      prisma.referral.findMany(),
      prisma.earningsLedger.findMany(),
      prisma.withdrawal.findMany(),
      prisma.notification.findMany(),
      prisma.platformSetting.findMany(),
      prisma.referralEligibility.findMany(),
      prisma.auditLog.findMany(),
      prisma.webhookEvent.findMany(),
      prisma.strategy.findMany(),
      prisma.article.findMany(),
      prisma.mediaAsset.findMany(),
      prisma.contactMessage.findMany(),
    ]);

    const mediaAssets = rawMediaAssets.map(({ binaryData, ...rest }) => {
      const buf = binaryData ? Buffer.from(binaryData) : null;
      return {
        ...rest,
        binaryDataBase64: buf ? buf.toString("base64") : null,
        binarySha256: buf ? crypto.createHash("sha256").update(buf).digest("hex") : null,
      };
    });

    const snapshot = {
      metadata: {
        target,
        host,
        database: dbId[0]?.current_database || "unknown",
        exportedAt: new Date().toISOString(),
        schemaModelsCovered: 27,
      },
      data: {
        users,
        accounts,
        sessions,
        verificationTokens,
        passwordResetTokens,
        categories,
        ebooks,
        ebookChapters,
        courses,
        courseLessons,
        lessonProgress,
        purchases,
        refundRecords,
        coupons,
        couponUsages,
        referrals,
        earningsLedger,
        withdrawals,
        notifications,
        platformSettings,
        referralEligibility,
        auditLogs,
        webhookEvents,
        strategies,
        articles,
        mediaAssets,
        contactMessages,
      },
    };

    const counts: Record<string, number> = {};
    for (const [k, v] of Object.entries(snapshot.data)) {
      counts[k] = v.length;
    }

    const backupsDir = path.resolve(process.cwd(), "backups");
    fs.mkdirSync(backupsDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const backupFile = path.join(backupsDir, `${target}-pre-reset-${ts}.json`);
    const payload = JSON.stringify(snapshot, null, 2);
    fs.writeFileSync(backupFile, payload, "utf-8");

    // Verify readability & integrity right after writing
    const readBack = fs.readFileSync(backupFile, "utf-8");
    const parsedBack = JSON.parse(readBack);
    const sha256 = crypto.createHash("sha256").update(readBack).digest("hex");
    if (
      !parsedBack?.data ||
      parsedBack.data.users?.length !== users.length ||
      parsedBack.data.mediaAssets?.length !== mediaAssets.length ||
      parsedBack.data.contactMessages?.length !== contactMessages.length
    ) {
      throw new Error("Backup verification failed after write.");
    }

    return { backupFile, sha256, counts };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const target = args.find((a) => a.startsWith("--target="))?.slice("--target=".length) as ResetTarget | undefined;
  const envFile = args.find((a) => a.startsWith("--env="))?.slice("--env=".length);
  if (!target || !["staging", "production"].includes(target) || !envFile) {
    console.error("Usage: tsx scripts/backup-database-snapshot.ts --target=<staging|production> --env=<env-file>");
    process.exit(1);
  }
  createVerifiedBackup(target, envFile)
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("Backup error:", err?.message || err);
      process.exit(1);
    });
}
