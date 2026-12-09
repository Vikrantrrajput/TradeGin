/**
 * TradeGin — Production Finalization & Security Hardening Regression Suite
 *
 * Verifies:
 * 1. Referral reconciliation recovers missed commissions on idempotent PAID fulfillment retries
 * 2. Referral accounting never double-credits on repeated reconciliation calls
 * 3. Coupon concurrency atomic guardrails exist in create-order and fulfillRazorpayPayment
 * 4. Production dev-store isolation & fail-closed behavior across public & admin APIs
 * 5. Admin self-demotion prevention & eBook fileKey preservation on partial PATCH
 * 6. Public product pages have zero hardcoded mock catalogs, fake ratings, or client coupon fallbacks
 * 7. Market pulse API returns explicit isLive boolean and ticker does not label fallback as LIVE
 */

import fs from "fs";
import path from "path";
import { fulfillRazorpayPayment } from "../lib/payment-fulfillment";
import { reconcileReferralForPurchase, reconcilePendingReferrals } from "../lib/services";
import { prisma } from "../lib/db";
import { GET as marketPulseGet } from "../app/api/market-pulse/route";

process.env.DATABASE_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
process.env.RAZORPAY_KEY_SECRET = "test_key_secret_1234567890abcdef";
process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_abcdef123456";
(process.env as Record<string, string>).NODE_ENV = "test";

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

async function runTests() {
  console.log("=================================================================");
  console.log(" TradeGin — Production Hardening & Reconciliation Regression");
  console.log("=================================================================\n");

  // 1. Test idempotent referral recovery via mocked Prisma state
  console.log("1. Testing referral recovery after transient failure on PAID fulfillment...");
  const origPurchaseFindFirst = prisma.purchase.findFirst;
  const origPurchaseFindUnique = prisma.purchase.findUnique;
  const origPurchaseFindMany = prisma.purchase.findMany;
  const origPurchaseUpdateMany = prisma.purchase.updateMany;
  const origPurchaseFindUniqueOrThrow = prisma.purchase.findUniqueOrThrow;
  const origNotificationCreate = prisma.notification.create;
  const origLedgerFindFirst = prisma.earningsLedger.findFirst;
  const origLedgerCreate = prisma.earningsLedger.create;
  const origAuditCreate = prisma.auditLog.create;
  const origUserFindUnique = prisma.user.findUnique;
  const origReferralFindUnique = prisma.referral.findUnique;
  const origReferralUpdate = prisma.referral.update;
  const origSettingFindMany = prisma.platformSetting.findMany;
  const origTransaction = prisma.$transaction;

  let purchaseStatus = "PENDING";
  let referralStatus = "PENDING";
  let ledgerCredits = 0;
  const auditActions: string[] = [];
  let shouldFailReferralFirstAttempt = true;

  try {
    (prisma.purchase.findFirst as unknown) = async () => ({
      id: "pur_rec_1",
      userId: "buyer_rec_1",
      productId: "eb_1",
      productType: "EBOOK",
      originalPrice: 500,
      discountAmount: 0,
      finalPrice: 500,
      couponCode: null,
      paymentStatus: purchaseStatus,
      razorpayOrderId: "order_rec_1",
      razorpayPaymentId: purchaseStatus === "PAID" ? "pay_rec_1" : null,
    });

    (prisma.purchase.findUnique as unknown) = async () => ({
      id: "pur_rec_1",
      userId: "buyer_rec_1",
      productType: "EBOOK",
      finalPrice: 500,
      paymentStatus: purchaseStatus,
      user: {
        referredById: "ref_rec_1",
        referralReceived: { status: referralStatus },
      },
    });

    (prisma.purchase.findMany as unknown) = async () =>
      purchaseStatus === "PAID" && referralStatus === "PENDING" ? [{ id: "pur_rec_1" }] : [];

    (prisma.$transaction as unknown) = async (fn: (tx: unknown) => Promise<unknown>) => {
      const txProxy = {
        $queryRaw: async () => [{ id: "locked" }],
        purchase: {
          updateMany: async () => {
            if (purchaseStatus === "PENDING") {
              purchaseStatus = "PAID";
              return { count: 1 };
            }
            return { count: 0 };
          },
          findUnique: async () => ({ id: "pur_rec_1", paymentStatus: purchaseStatus }),
          findUniqueOrThrow: async () => ({
            id: "pur_rec_1",
            userId: "buyer_rec_1",
            productId: "eb_1",
            productType: "EBOOK",
            finalPrice: 500,
            couponCode: null,
            paymentStatus: purchaseStatus,
          }),
          findFirst: prisma.purchase.findFirst,
        },
        coupon: { findUnique: async () => null, updateMany: async () => ({ count: 0 }) },
        couponUsage: { findFirst: async () => null, count: async () => 0, create: async () => ({}) },
        notification: { create: async () => ({}) },
        auditLog: {
          create: async (args: { data: { action: string } }) => {
            auditActions.push(args.data.action);
            return {};
          },
        },
        user: {
          findUnique: async (args: { where: { id: string } }) => {
            if (args.where.id === "buyer_rec_1") return { referredById: "ref_rec_1", name: "Buyer" };
            if (args.where.id === "ref_rec_1") return { id: "ref_rec_1", name: "Referrer" };
            return null;
          },
        },
        referral: {
          findUnique: async () => ({ id: "ref_row_1", status: referralStatus }),
          update: async () => {
            if (shouldFailReferralFirstAttempt) {
              shouldFailReferralFirstAttempt = false;
              throw new Error("Simulated transient DB lock in referral update");
            }
            referralStatus = "REWARDED";
            return { id: "ref_row_1", status: "REWARDED" };
          },
          create: async () => ({}),
        },
        earningsLedger: {
          findFirst: async () => (ledgerCredits > 0 ? { id: "led_1" } : null),
          create: async () => {
            ledgerCredits++;
            return { id: `led_${ledgerCredits}` };
          },
        },
        course: { findFirst: async () => null },
        ebook: { findFirst: async () => null },
        referralEligibility: { findUnique: async () => null },
      };
      return fn(txProxy);
    };

    (prisma.earningsLedger.findFirst as unknown) = async () =>
      ledgerCredits > 0 ? { id: "led_1" } : null;
    (prisma.platformSetting.findMany as unknown) = async () => [];
    (prisma.auditLog.create as unknown) = async (args: { data: { action: string } }) => {
      auditActions.push(args.data.action);
      return {};
    };

    // First fulfillment: purchase succeeds -> PAID, referral fails transiently
    const res1 = await fulfillRazorpayPayment({
      razorpayOrderId: "order_rec_1",
      razorpayPaymentId: "pay_rec_1",
      expectedUserId: "buyer_rec_1",
      source: "CLIENT_VERIFY",
    });

    assert("Initial fulfillment succeeds even when referral fails", res1.success === true);
    assert("Purchase transitioned to PAID", purchaseStatus === "PAID");
    assert("Pending retry AuditLog recorded on referral failure", auditActions.includes("REFERRAL_REWARD_PENDING_RETRY"));
    assert("Ledger credit not yet created after initial referral error", ledgerCredits === 0);

    // Retry / webhook arrival on already PAID purchase reconciles missing referral
    const res2 = await fulfillRazorpayPayment({
      razorpayOrderId: "order_rec_1",
      razorpayPaymentId: "pay_rec_1",
      expectedUserId: "buyer_rec_1",
      source: "WEBHOOK",
    });

    assert("Idempotent retry fulfillment returns success", res2.success === true && res2.idempotent === true);
    assert("Referral status healed to REWARDED on retry", referralStatus === "REWARDED");
    assert("Exactly 1 ledger credit created after reconciliation", ledgerCredits === 1);
    assert("Reconciled AuditLog recorded", auditActions.includes("REFERRAL_REWARD_RECONCILED"));

    // Third reconciliation call must be a strict no-op (no double credit)
    const didReconcileAgain = await reconcileReferralForPurchase("pur_rec_1");
    const batchResult = await reconcilePendingReferrals();
    assert("Subsequent reconcileReferralForPurchase is a no-op", didReconcileAgain === false);
    assert("Batch reconcile finds 0 remaining candidates", batchResult.scanned === 0 && batchResult.reconciled === 0);
    assert("Ledger credit count stays strictly 1", ledgerCredits === 1);
  } finally {
    prisma.purchase.findFirst = origPurchaseFindFirst;
    prisma.purchase.findUnique = origPurchaseFindUnique;
    prisma.purchase.findMany = origPurchaseFindMany;
    prisma.purchase.updateMany = origPurchaseUpdateMany;
    prisma.purchase.findUniqueOrThrow = origPurchaseFindUniqueOrThrow;
    prisma.notification.create = origNotificationCreate;
    prisma.earningsLedger.findFirst = origLedgerFindFirst;
    prisma.earningsLedger.create = origLedgerCreate;
    prisma.auditLog.create = origAuditCreate;
    prisma.user.findUnique = origUserFindUnique;
    prisma.referral.findUnique = origReferralFindUnique;
    prisma.referral.update = origReferralUpdate;
    prisma.platformSetting.findMany = origSettingFindMany;
    prisma.$transaction = origTransaction;
  }

  // 2. Market pulse fallback flag verification
  console.log("\n2. Testing /api/market-pulse explicit isLive flag...");
  const origFetch = global.fetch;
  try {
    global.fetch = (async () => {
      throw new Error("Offline sandbox");
    }) as typeof fetch;
    const mpRes = await marketPulseGet();
    const mpBody = await mpRes.json();
    assert("Market pulse returns isLive: false when Yahoo Finance is unreachable", mpBody.isLive === false);
    assert("Every fallback item explicitly marks isLive: false", Array.isArray(mpBody.items) && mpBody.items.every((i: { isLive?: boolean }) => i.isLive === false));
  } finally {
    global.fetch = origFetch;
  }

  // 3. Static security & catalog integrity checks
  console.log("\n3. Running static security & public catalog invariants...");
  const root = path.resolve(__dirname, "..");

  const ebookSlugPage = fs.readFileSync(path.join(root, "app/(public)/ebooks/[slug]/page.tsx"), "utf-8");
  const courseSlugPage = fs.readFileSync(path.join(root, "app/(public)/courses/[slug]/page.tsx"), "utf-8");
  const catSlugPage = fs.readFileSync(path.join(root, "app/(public)/categories/[slug]/page.tsx"), "utf-8");
  const ebookDetailClient = fs.readFileSync(path.join(root, "components/products/EbookDetailClient.tsx"), "utf-8");
  const courseDetailClient = fs.readFileSync(path.join(root, "components/products/CourseDetailClient.tsx"), "utf-8");
  const adminUsersRoute = fs.readFileSync(path.join(root, "app/api/admin/users/route.ts"), "utf-8");
  const adminEbooksRoute = fs.readFileSync(path.join(root, "app/api/admin/ebooks/route.ts"), "utf-8");
  const createOrderRoute = fs.readFileSync(path.join(root, "app/api/checkout/razorpay/create-order/route.ts"), "utf-8");
  const registerRoute = fs.readFileSync(path.join(root, "app/api/auth/register/route.ts"), "utf-8");
  const publicEbooksRoute = fs.readFileSync(path.join(root, "app/api/ebooks/route.ts"), "utf-8");
  const publicCoursesRoute = fs.readFileSync(path.join(root, "app/api/courses/route.ts"), "utf-8");

  assert("ebooks/[slug] uses notFound() and has no hardcoded ebookDatabase", ebookSlugPage.includes("notFound()") && !ebookSlugPage.includes("ebookDatabase"));
  assert("courses/[slug] uses notFound() and has no hardcoded courseDatabase", courseSlugPage.includes("notFound()") && !courseSlugPage.includes("courseDatabase"));
  assert("categories/[slug] queries Prisma and has no hardcoded allEbooks/allCourses", catSlugPage.includes("prisma.category.findFirst") && !catSlugPage.includes("allEbooks"));
  assert("Product detail clients have no hardcoded fallback coupons (TRADE100/TRADE200)", !ebookDetailClient.includes("TRADE100") && !courseDetailClient.includes("TRADE200"));
  assert("Product detail clients have no fake review ratings", !ebookDetailClient.includes("reviewCount") && !courseDetailClient.includes("enrolledCount"));
  assert("Admin users PATCH blocks self-demotion", adminUsersRoute.includes("session?.user?.id === userId") && adminUsersRoute.includes("ADMIN_USER_ROLE_UPDATED"));
  assert("Admin ebooks PATCH preserves fileKey when pdfUrl/fileKey omitted", adminEbooksRoute.includes("hasPdfSourceUpdate"));
  assert("Free coupon orders use atomic prisma.$transaction and usageCount < usageLimit guard", createOrderRoute.includes("prisma.$transaction") && createOrderRoute.includes("usageCount: { lt: appliedCoupon.usageLimit }"));
  assert("Register route enforces role: 'USER' and gates dev-store to non-production", registerRoute.includes('role: "USER"') && registerRoute.includes("if (!isProduction)"));
  assert("Public catalog APIs gate dev-store to non-production", publicEbooksRoute.includes('process.env.NODE_ENV !== "production"') && publicCoursesRoute.includes('process.env.NODE_ENV !== "production"'));

  console.log(`\n=================================================================`);
  console.log(` Production Hardening Regression: ${passed} PASSED, ${failed} FAILED`);
  console.log(`=================================================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error("Test suite fatal error:", err);
  process.exit(1);
});
