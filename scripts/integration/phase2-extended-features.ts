/**
 * TradeGin — Phase 2 Extended Features Integration Test Suite
 * 
 * Verifies live PostgreSQL database behavior for:
 * 1. Strategy creation, slug indexing, and active/featured queries
 * 2. Article creation, slug indexing, and active/featured queries
 * 3. Referral Snapshot Metadata: commissionRate & commissionableAmount verification
 * 4. User Order history retrieval with payment & product metadata
 * 
 * SAFETY:
 * - Operates strictly within isolated TestContext provided by harness.ts.
 * - All synthetic entities are tagged with RUN_ID and tracked for deterministic cleanup.
 */

import { initTestContext, cleanupTestRun, sanitizeError, TestContext } from "./harness";
import { Decimal } from "@prisma/client/runtime/library";
import { ProductType, PaymentStatus, Role, ReferralStatus, DiscountType } from "@prisma/client";
import { fulfillRazorpayPayment } from "../../lib/payment-fulfillment";

interface TestReportItem {
  id: number;
  name: string;
  passed: boolean;
  details: string;
}

const report: TestReportItem[] = [];

function recordTest(id: number, name: string, condition: boolean, details: string) {
  report.push({
    id,
    name,
    passed: Boolean(condition),
    details,
  });
  const icon = condition ? "  [PASS]" : "  [FAIL]";
  console.log(`${icon} Extended Test ${id}: ${name} — ${details}`);
}

export async function runPhase2ExtendedTests(): Promise<boolean> {
  let ctx: TestContext | null = null;

  try {
    ctx = await initTestContext();
    const { prisma, runId, track } = ctx;

    console.log("Starting TradeGin Phase 2 Extended Features Live DB Verification...\n");

    // -------------------------------------------------------------------------
    // TEST 1: Strategy Model CRUD & Field Integrity
    // -------------------------------------------------------------------------
    const strategySlug = `strategy-${runId}`;
    const strategy = await prisma.strategy.create({
      data: {
        title: "Nifty 15-Min ORB Strategy",
        slug: strategySlug,
        category: "Intraday Index",
        timeframe: "15m",
        winRate: "72%",
        riskReward: "1:2.5",
        market: "Nifty 50",
        description: "High-probability opening range breakout with volume confirmation.",
        rules: [
          "Wait for 15m candle close",
          "Confirm breakout volume > 20 EMA",
          "Stop loss below previous pivot",
        ],
        indicatorBadge: "Pure Price Action",
        difficulty: "Intermediate",
        active: true,
        featured: true,
      },
    });
    track.strategy(strategy.id);

    const fetchedStrategy = await prisma.strategy.findUnique({
      where: { slug: strategySlug },
    });

    recordTest(
      1,
      "Strategy Model Creation and Slug Query",
      fetchedStrategy !== null &&
        fetchedStrategy.title === "Nifty 15-Min ORB Strategy" &&
        fetchedStrategy.rules.length === 3 &&
        fetchedStrategy.featured === true,
      `Strategy '${fetchedStrategy?.title}' persisted with 3 execution rules and featured=true`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Article Model CRUD & Markdown Content
    // -------------------------------------------------------------------------
    const articleSlug = `article-${runId}`;
    const article = await prisma.article.create({
      data: {
        title: "Mastering Risk-Reward Ratios in Indian Equities",
        slug: articleSlug,
        category: "Risk Management",
        content: "### Risk First\nNever risk more than 1% of total portfolio on any single trade.",
        excerpt: "A comprehensive guide to managing drawdown and asymmetric upside.",
        author: "TradeGin Research Desk",
        readTime: "4 min read",
        active: true,
        featured: true,
      },
    });
    track.article(article.id);

    const fetchedArticle = await prisma.article.findUnique({
      where: { slug: articleSlug },
    });

    recordTest(
      2,
      "Article Model Creation and Content Persistence",
      fetchedArticle !== null &&
        fetchedArticle.author === "TradeGin Research Desk" &&
        fetchedArticle.content.includes("### Risk First") &&
        fetchedArticle.readTime === "4 min read",
      `Article '${fetchedArticle?.title}' persisted with full content and metadata`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Referral Snapshot Metadata Persistence
    // -------------------------------------------------------------------------
    const referrer = await prisma.user.create({
      data: {
        name: "Metadata Referrer",
        email: `${runId}_meta_ref@integration.tradegin.local`,
        referralCode: `REF_META_${runId}`,
        role: Role.USER,
      },
    });
    track.user(referrer.id);

    const buyer = await prisma.user.create({
      data: {
        name: "Metadata Buyer",
        email: `${runId}_meta_buy@integration.tradegin.local`,
        referralCode: `BUY_META_${runId}`,
        referredById: referrer.id,
        role: Role.USER,
      },
    });
    track.user(buyer.id);

    const category = await prisma.category.create({
      data: {
        name: `Meta Cat ${runId}`,
        slug: `cat-meta-${runId}`,
        type: "COURSE",
      },
    });
    track.category(category.id);

    const course = await prisma.course.create({
      data: {
        title: "Price Action Blueprint",
        slug: `course-meta-${runId}`,
        shortDescription: "Course",
        description: "Full Course",
        price: new Decimal("2000.00"),
        active: true,
        categoryId: category.id,
      },
    });
    track.course(course.id);

    const coupon = await prisma.coupon.create({
      data: {
        code: `DISC_${runId}`,
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("500.00"),
        active: true,
        usageLimit: 10,
        perUserLimit: 1,
      },
    });
    track.coupon(coupon.id);

    const orderId = `order_${runId}_meta`;
    const paymentId = `pay_${runId}_meta`;

    const purchase = await prisma.purchase.create({
      data: {
        userId: buyer.id,
        productId: course.id,
        productType: ProductType.COURSE,
        originalPrice: new Decimal("2000.00"),
        discountAmount: new Decimal("500.00"),
        finalPrice: new Decimal("1500.00"),
        couponCode: coupon.code,
        razorpayOrderId: orderId,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    track.purchase(purchase.id);

    // Fulfill payment
    await fulfillRazorpayPayment({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      expectedAmountPaise: 150000,
      currency: "INR",
      source: "WEBHOOK",
    });

    const referral = await prisma.referral.findUnique({
      where: { referredUserId: buyer.id },
    });

    const hasSnapshot =
      referral !== null &&
      referral.status === ReferralStatus.REWARDED &&
      Number(referral.rewardAmount) === 150 && // 10% of 1500
      Number(referral.commissionRate) === 10 &&
      Number(referral.commissionableAmount) === 1500;

    recordTest(
      3,
      "Referral Snapshot Metadata (Rate & Commissionable Amount)",
      hasSnapshot,
      `Referral reward ₹${referral?.rewardAmount} snapshotted rate: ${referral?.commissionRate}% on commissionable base: ₹${referral?.commissionableAmount}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: User Orders Query & Association Verification
    // -------------------------------------------------------------------------
    const userPurchases = await prisma.purchase.findMany({
      where: { userId: buyer.id },
      include: { coupon: true },
    });

    const orderVerified =
      userPurchases.length === 1 &&
      userPurchases[0].paymentStatus === PaymentStatus.PAID &&
      userPurchases[0].razorpayPaymentId === paymentId &&
      userPurchases[0].coupon?.code === coupon.code &&
      Number(userPurchases[0].finalPrice) === 1500;

    recordTest(
      4,
      "User Order History Query with Financial Breakdown",
      orderVerified,
      `Retrieved 1 purchase for buyer with finalPrice=₹1500, coupon=${coupon.code}, status=PAID, paymentId=${paymentId}`
    );

    // -------------------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------------------
    const allPassed = report.every((r) => r.passed);
    console.log("\n=================================================");
    console.log(`Phase 2 Extended Tests: ${allPassed ? "ALL 4 CHECKS PASSED" : "TESTS FAILED"}`);
    console.log("=================================================");
    for (const r of report) {
      console.log(`${r.passed ? "✓" : "✗"} [Test ${r.id}] ${r.name}`);
    }

    return allPassed;
  } catch (err: any) {
    console.error("\nFATAL EXTENDED SUITE ERROR:", sanitizeError(err?.message || String(err)));
    return false;
  } finally {
    if (ctx) {
      await cleanupTestRun(ctx);
    }
  }
}

if (require.main === module) {
  runPhase2ExtendedTests()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error("Unhandled error:", sanitizeError(err?.message || String(err)));
      process.exit(1);
    });
}

