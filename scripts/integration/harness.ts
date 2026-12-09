/**
 * TradeGin — Isolated PostgreSQL Integration Test Harness
 * 
 * SAFETY INVARIANTS:
 * 1. Exact Approved Hostname Allowlisting:
 *    DATABASE_URL must match APPROVED_INTEGRATION_POOLED_HOST exactly.
 *    DIRECT_URL must match APPROVED_INTEGRATION_DIRECT_HOST exactly.
 *    Strictly blocks Production, Development, and persistent Staging (ep-wandering-wildflower-az92prx9).
 * 2. Fail-Closed Design:
 *    Zero fallback to .env.local, .env.staging.local, or lib/dev-store.ts.
 * 3. Scoped Cleanup:
 *    Tracks exact entity IDs created during the test run AND enforces RUN_ID scoping.
 *    Deletes dependent entities in strict reverse foreign-key order.
 * 4. Credential Redaction:
 *    Passwords, secrets, and raw connection URLs are never logged.
 */

import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";

// ==============================================================================
// 1. EXACT APPROVED INTEGRATION HOSTNAME CONFIGURATION
// ==============================================================================
// Dedicated Neon integration branch: integration-test-2026-10-31 (Parent: Staging)
export const APPROVED_INTEGRATION_DIRECT_HOST = "ep-old-waterfall-azz1r93i.c-3.ap-southeast-1.aws.neon.tech";
export const APPROVED_INTEGRATION_POOLED_HOST = "ep-old-waterfall-azz1r93i-pooler.c-3.ap-southeast-1.aws.neon.tech";
export const APPROVED_INTEGRATION_DATABASE    = "neondb";

// Prohibited endpoints that can NEVER be targeted by integration tests
const FORBIDDEN_HOST_PATTERNS = [
  /ep-wandering-wildflower-az92prx9/i, // Persistent Staging branch
  /production/i,                       // Any production identifier
  /tradegin-prod/i,
  /localhost/i,                        // Local dev
  /127\.0\.0\.1/,
  /0\.0\.0\.0/,
];

export interface IntegrationEnvConfig {
  dbUrl: string;
  directUrl: string;
  directHost: string;
  pooledHost: string;
  database: string;
}

export function sanitizeError(msg: string): string {
  return msg
    .replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@")
    .replace(/:([^\s/:@]+)@/g, ":[REDACTED]@");
}

export function loadAndValidateIntegrationEnv(): IntegrationEnvConfig {
  const cwd = process.cwd();
  const envPath = path.resolve(cwd, ".env.integration.local");

  if (!fs.existsSync(envPath)) {
    throw new Error(
      "SECURITY ABORT: .env.integration.local does not exist.\n" +
      "Integration tests require an isolated, disposable Neon branch configuration.\n" +
      "Create .env.integration.local with DATABASE_URL and DIRECT_URL for the integration branch."
    );
  }

  const envContent = fs.readFileSync(envPath, "utf-8");
  let dbUrl = "";
  let directUrl = "";

  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.substring(0, eqIdx).trim();
      let val = trimmed.substring(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.substring(1, val.length - 1);
      }
      if (key === "DATABASE_URL") dbUrl = val;
      if (key === "DIRECT_URL") directUrl = val;
    }
  }

  if (!dbUrl || !directUrl) {
    throw new Error("SECURITY ABORT: Both DATABASE_URL and DIRECT_URL must be defined in .env.integration.local.");
  }

  if (dbUrl.includes("USER:PASSWORD") || directUrl.includes("USER:PASSWORD")) {
    throw new Error("SECURITY ABORT: Placeholder credentials detected in .env.integration.local. Configure valid integration credentials before running.");
  }

  let parsedDb: URL;
  let parsedDirect: URL;
  try {
    parsedDb = new URL(dbUrl);
    parsedDirect = new URL(directUrl);
  } catch {
    throw new Error("SECURITY ABORT: Failed to parse integration database URLs.");
  }

  const directHost = parsedDirect.host.toLowerCase();
  const pooledHost = parsedDb.host.toLowerCase();
  const dbNameFromDirect = parsedDirect.pathname.replace(/^\//, "").toLowerCase();
  const dbNameFromPooled = parsedDb.pathname.replace(/^\//, "").toLowerCase();

  // Check 1: Target database must be 'neondb' on BOTH connection strings
  if (dbNameFromDirect !== APPROVED_INTEGRATION_DATABASE) {
    throw new Error(`SECURITY ABORT: DIRECT_URL target database is '${dbNameFromDirect}', expected '${APPROVED_INTEGRATION_DATABASE}'.`);
  }
  if (dbNameFromPooled !== APPROVED_INTEGRATION_DATABASE) {
    throw new Error(`SECURITY ABORT: DATABASE_URL target database is '${dbNameFromPooled}', expected '${APPROVED_INTEGRATION_DATABASE}'.`);
  }

  // Check 2: SSL must be enforced on both URLs
  if (!/(?:[?&])sslmode=require(?:&|$)/i.test(dbUrl) || !/(?:[?&])sslmode=require(?:&|$)/i.test(directUrl)) {
    throw new Error("SECURITY ABORT: Both URLs in .env.integration.local must enforce 'sslmode=require'.");
  }

  // Check 3: Strictly block forbidden hosts (Production, Dev, Persistent Staging)
  for (const pattern of FORBIDDEN_HOST_PATTERNS) {
    if (pattern.test(directHost) || pattern.test(pooledHost)) {
      throw new Error(
        `SECURITY VIOLATION: Integration test connection to prohibited endpoint detected (${pattern}).\n` +
        "Integration tests are STRICTLY PROHIBITED from connecting to Production, Development, or Persistent Staging."
      );
    }
  }

  // Check 4: Exact Approved Integration Hostname Equality Validation
  if (directHost !== APPROVED_INTEGRATION_DIRECT_HOST.toLowerCase().trim()) {
    throw new Error(
      `SECURITY ABORT: DIRECT_URL host does not match the exact approved integration direct host:\n` +
      `  Expected : ${APPROVED_INTEGRATION_DIRECT_HOST}\n` +
      `  Found    : ${directHost}\n` +
      "Rejecting unauthorized database connection."
    );
  }

  if (pooledHost !== APPROVED_INTEGRATION_POOLED_HOST.toLowerCase().trim()) {
    throw new Error(
      `SECURITY ABORT: DATABASE_URL host does not match the exact approved integration pooled host:\n` +
      `  Expected : ${APPROVED_INTEGRATION_POOLED_HOST}\n` +
      `  Found    : ${pooledHost}\n` +
      "Rejecting unauthorized database connection."
    );
  }

  return {
    dbUrl,
    directUrl,
    directHost,
    pooledHost,
    database: APPROVED_INTEGRATION_DATABASE,
  };
}

// ==============================================================================
// 2. ISOLATED TEST CONTEXT & EXPLICIT RECORD TRACKER
// ==============================================================================

export interface EntityTracker {
  couponUsageIds: string[];
  refundRecordIds: string[];
  referralIds: string[];
  earningsLedgerIds: string[];
  withdrawalIds: string[];
  auditLogIds: string[];
  notificationIds: string[];
  purchaseIds: string[];
  courseLessonIds: string[];
  courseIds: string[];
  ebookIds: string[];
  strategyIds: string[];
  articleIds: string[];
  categoryIds: string[];
  couponIds: string[];
  webhookEventIds: string[];
  userIds: string[];
}

export interface TestContext {
  prisma: PrismaClient;
  runId: string;
  config: IntegrationEnvConfig;
  track: {
    user: (id: string) => void;
    category: (id: string) => void;
    course: (id: string) => void;
    lesson: (id: string) => void;
    ebook: (id: string) => void;
    strategy: (id: string) => void;
    article: (id: string) => void;
    purchase: (id: string) => void;
    coupon: (id: string) => void;
    couponUsage: (id: string) => void;
    refundRecord: (id: string) => void;
    referral: (id: string) => void;
    earningsLedger: (id: string) => void;
    withdrawal: (id: string) => void;
    auditLog: (id: string) => void;
    notification: (id: string) => void;
    webhookEvent: (id: string) => void;
  };
  trackedIds: EntityTracker;
}

export function createRunId(): string {
  const timestamp = Date.now();
  const rand = crypto.randomBytes(4).toString("hex");
  return `tg_int_${timestamp}_${rand}`;
}

export async function initTestContext(): Promise<TestContext> {
  // Enforce test environment
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";

  const config = loadAndValidateIntegrationEnv();

  // Inject into process.env so app services importing '@/lib/db' use the integration branch
  process.env.DATABASE_URL = config.directUrl;
  process.env.DIRECT_URL = config.directUrl;

  console.log("=== TradeGin Integration Test Harness ===");
  console.log(`Target Database : ${config.database}`);
  console.log(`Direct Host     : ${config.directHost} (Verified exact)`);
  console.log(`Pooled Host     : ${config.pooledHost} (Verified exact)`);
  console.log("Credentials     : [REDACTED]");
  console.log("Dev-Store Mode  : DISABLED (Fail-closed live DB only)");

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: config.directUrl,
      },
    },
  });

  const runId = createRunId();
  console.log(`Test Run ID     : ${runId}\n`);

  const trackedIds: EntityTracker = {
    couponUsageIds: [],
    refundRecordIds: [],
    referralIds: [],
    earningsLedgerIds: [],
    withdrawalIds: [],
    auditLogIds: [],
    notificationIds: [],
    purchaseIds: [],
    courseLessonIds: [],
    courseIds: [],
    ebookIds: [],
    strategyIds: [],
    articleIds: [],
    categoryIds: [],
    couponIds: [],
    webhookEventIds: [],
    userIds: [],
  };

  const track = {
    user: (id: string) => { if (id && !trackedIds.userIds.includes(id)) trackedIds.userIds.push(id); },
    category: (id: string) => { if (id && !trackedIds.categoryIds.includes(id)) trackedIds.categoryIds.push(id); },
    course: (id: string) => { if (id && !trackedIds.courseIds.includes(id)) trackedIds.courseIds.push(id); },
    lesson: (id: string) => { if (id && !trackedIds.courseLessonIds.includes(id)) trackedIds.courseLessonIds.push(id); },
    ebook: (id: string) => { if (id && !trackedIds.ebookIds.includes(id)) trackedIds.ebookIds.push(id); },
    strategy: (id: string) => { if (id && !trackedIds.strategyIds.includes(id)) trackedIds.strategyIds.push(id); },
    article: (id: string) => { if (id && !trackedIds.articleIds.includes(id)) trackedIds.articleIds.push(id); },
    purchase: (id: string) => { if (id && !trackedIds.purchaseIds.includes(id)) trackedIds.purchaseIds.push(id); },
    coupon: (id: string) => { if (id && !trackedIds.couponIds.includes(id)) trackedIds.couponIds.push(id); },
    couponUsage: (id: string) => { if (id && !trackedIds.couponUsageIds.includes(id)) trackedIds.couponUsageIds.push(id); },
    refundRecord: (id: string) => { if (id && !trackedIds.refundRecordIds.includes(id)) trackedIds.refundRecordIds.push(id); },
    referral: (id: string) => { if (id && !trackedIds.referralIds.includes(id)) trackedIds.referralIds.push(id); },
    earningsLedger: (id: string) => { if (id && !trackedIds.earningsLedgerIds.includes(id)) trackedIds.earningsLedgerIds.push(id); },
    withdrawal: (id: string) => { if (id && !trackedIds.withdrawalIds.includes(id)) trackedIds.withdrawalIds.push(id); },
    auditLog: (id: string) => { if (id && !trackedIds.auditLogIds.includes(id)) trackedIds.auditLogIds.push(id); },
    notification: (id: string) => { if (id && !trackedIds.notificationIds.includes(id)) trackedIds.notificationIds.push(id); },
    webhookEvent: (id: string) => { if (id && !trackedIds.webhookEventIds.includes(id)) trackedIds.webhookEventIds.push(id); },
  };

  return { prisma, runId, config, track, trackedIds };
}

// ==============================================================================
// 3. DETERMINISTIC DUAL-LAYER TEARDOWN (EXACT IDS & RUN_ID SCOPED)
// ==============================================================================

export async function cleanupTestRun(ctx: TestContext): Promise<void> {
  const { prisma, runId, trackedIds } = ctx;

  if (!runId || !runId.startsWith("tg_int_")) {
    throw new Error(`SAFETY ABORT: Refusing to clean up with invalid runId: '${runId}'`);
  }

  console.log(`\nExecuting dual-layer scoped cleanup for runId: ${runId}...`);

  try {
    // Strict Reverse Foreign-Key Dependency Order:

    // 1. RefundRecord (child of Purchase)
    const delRefunds = await prisma.refundRecord.deleteMany({
      where: {
        OR: [
          ...(trackedIds.refundRecordIds.length > 0 ? [{ id: { in: trackedIds.refundRecordIds } }] : []),
          ...(trackedIds.purchaseIds.length > 0 ? [{ purchaseId: { in: trackedIds.purchaseIds } }] : []),
          { purchase: { razorpayOrderId: { contains: runId } } },
          { razorpayRefundId: { contains: runId } },
        ],
      },
    });

    // 2. CouponUsage (child of Coupon)
    const delUsages = await prisma.couponUsage.deleteMany({
      where: {
        OR: [
          ...(trackedIds.couponUsageIds.length > 0 ? [{ id: { in: trackedIds.couponUsageIds } }] : []),
          ...(trackedIds.purchaseIds.length > 0 ? [{ purchaseId: { in: trackedIds.purchaseIds } }] : []),
          ...(trackedIds.couponIds.length > 0 ? [{ couponId: { in: trackedIds.couponIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ userId: { in: trackedIds.userIds } }] : []),
          { coupon: { code: { contains: runId } } },
        ],
      },
    });

    // 3. Referral (child of User and Purchase)
    const delReferrals = await prisma.referral.deleteMany({
      where: {
        OR: [
          ...(trackedIds.referralIds.length > 0 ? [{ id: { in: trackedIds.referralIds } }] : []),
          ...(trackedIds.purchaseIds.length > 0 ? [{ purchaseId: { in: trackedIds.purchaseIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ referrerId: { in: trackedIds.userIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ referredUserId: { in: trackedIds.userIds } }] : []),
          { referrer: { email: { contains: runId } } },
          { referredUser: { email: { contains: runId } } },
          { purchase: { razorpayOrderId: { contains: runId } } },
        ],
      },
    });

    // 4. Purchase (child of User and Coupon)
    const delPurchases = await prisma.purchase.deleteMany({
      where: {
        OR: [
          ...(trackedIds.purchaseIds.length > 0 ? [{ id: { in: trackedIds.purchaseIds } }] : []),
          { razorpayOrderId: { contains: runId } },
          { stripeSessionId: { contains: runId } },
          { user: { email: { contains: runId } } },
        ],
      },
    });

    // 5. CourseLesson (child of Course)
    const delLessons = await prisma.courseLesson.deleteMany({
      where: {
        OR: [
          ...(trackedIds.courseLessonIds.length > 0 ? [{ id: { in: trackedIds.courseLessonIds } }] : []),
          ...(trackedIds.courseIds.length > 0 ? [{ courseId: { in: trackedIds.courseIds } }] : []),
          { course: { slug: { contains: runId } } },
        ],
      },
    });

    // 6. Course & Ebook (children of Category)
    const delCourses = await prisma.course.deleteMany({
      where: {
        OR: [
          ...(trackedIds.courseIds.length > 0 ? [{ id: { in: trackedIds.courseIds } }] : []),
          { slug: { contains: runId } },
        ],
      },
    });

    const delEbooks = await prisma.ebook.deleteMany({
      where: {
        OR: [
          ...(trackedIds.ebookIds.length > 0 ? [{ id: { in: trackedIds.ebookIds } }] : []),
          { slug: { contains: runId } },
        ],
      },
    });

    // Strategy & Article entities
    await prisma.strategy.deleteMany({
      where: {
        OR: [
          ...(trackedIds.strategyIds.length > 0 ? [{ id: { in: trackedIds.strategyIds } }] : []),
          { slug: { contains: runId } },
        ],
      },
    });

    await prisma.article.deleteMany({
      where: {
        OR: [
          ...(trackedIds.articleIds.length > 0 ? [{ id: { in: trackedIds.articleIds } }] : []),
          { slug: { contains: runId } },
        ],
      },
    });

    // 7. Category (parent of Course and Ebook)
    const delCategories = await prisma.category.deleteMany({
      where: {
        OR: [
          ...(trackedIds.categoryIds.length > 0 ? [{ id: { in: trackedIds.categoryIds } }] : []),
          { slug: { contains: runId } },
        ],
      },
    });

    // 8. Coupon (parent of Purchase and CouponUsage)
    const delCoupons = await prisma.coupon.deleteMany({
      where: {
        OR: [
          ...(trackedIds.couponIds.length > 0 ? [{ id: { in: trackedIds.couponIds } }] : []),
          { code: { contains: runId } },
        ],
      },
    });

    // 8b. AuditLog (by tracked IDs, withdrawal entityIds, or tracked userIds)
    if (
      trackedIds.auditLogIds.length > 0 ||
      trackedIds.withdrawalIds.length > 0 ||
      trackedIds.userIds.length > 0
    ) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            ...(trackedIds.auditLogIds.length > 0 ? [{ id: { in: trackedIds.auditLogIds } }] : []),
            ...(trackedIds.withdrawalIds.length > 0 ? [{ entityId: { in: trackedIds.withdrawalIds } }] : []),
            ...(trackedIds.userIds.length > 0 ? [{ userId: { in: trackedIds.userIds } }] : []),
          ],
        },
      });
    }

    // 8c. Withdrawal (child of User)
    const delWithdrawals = await prisma.withdrawal.deleteMany({
      where: {
        OR: [
          ...(trackedIds.withdrawalIds.length > 0 ? [{ id: { in: trackedIds.withdrawalIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ userId: { in: trackedIds.userIds } }] : []),
          { user: { email: { contains: runId } } },
        ],
      },
    });

    // 9. EarningsLedger (child of User)
    const delLedger = await prisma.earningsLedger.deleteMany({
      where: {
        OR: [
          ...(trackedIds.earningsLedgerIds.length > 0 ? [{ id: { in: trackedIds.earningsLedgerIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ userId: { in: trackedIds.userIds } }] : []),
          { referenceId: { contains: runId } },
          { user: { email: { contains: runId } } },
        ],
      },
    });

    // 10. Notification (child of User)
    const delNotifications = await prisma.notification.deleteMany({
      where: {
        OR: [
          ...(trackedIds.notificationIds.length > 0 ? [{ id: { in: trackedIds.notificationIds } }] : []),
          ...(trackedIds.userIds.length > 0 ? [{ userId: { in: trackedIds.userIds } }] : []),
          { user: { email: { contains: runId } } },
        ],
      },
    });

    // 11. WebhookEvent (standalone)
    const delWebhooks = await prisma.webhookEvent.deleteMany({
      where: {
        OR: [
          ...(trackedIds.webhookEventIds.length > 0 ? [{ id: { in: trackedIds.webhookEventIds } }] : []),
          { eventId: { contains: runId } },
        ],
      },
    });

    // 12. User (parent of Purchase, EarningsLedger, Notification, Referral)
    const delUsers = await prisma.user.deleteMany({
      where: {
        OR: [
          ...(trackedIds.userIds.length > 0 ? [{ id: { in: trackedIds.userIds } }] : []),
          { email: { contains: runId } },
          { referralCode: { contains: runId } },
        ],
      },
    });

    console.log(
      `Cleanup finished: ${delUsers.count} users, ${delCategories.count} categories, ` +
      `${delCourses.count} courses, ${delLessons.count} lessons, ${delEbooks.count} ebooks, ` +
      `${delCoupons.count} coupons, ${delPurchases.count} purchases, ${delUsages.count} couponUsages, ` +
      `${delReferrals.count} referrals, ${delRefunds.count} refundRecords, ${delWithdrawals.count} withdrawals, ${delLedger.count} ledgerEntries, ` +
      `${delNotifications.count} notifications, ${delWebhooks.count} webhookEvents deleted.`
    );
  } catch (err: any) {
    const errorMsg = sanitizeError(err?.message || String(err));
    console.error(`\n[CLEANUP FAILURE] Scoped cleanup for runId ${runId} encountered an error:`, errorMsg);
    throw new Error(`Integration test cleanup failed for runId ${runId}: ${errorMsg}`);
  } finally {
    await prisma.$disconnect();
  }
}
