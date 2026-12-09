/**
 * TradeGin — Phase 2 Database-Backed Hardening & Regression Integration Suite
 *
 * Verifies against the isolated disposable Neon PostgreSQL integration branch:
 * 1. Referral commission reconciliation (recovering missed commission on PAID purchase without double-crediting)
 * 2. Duplicate and concurrent webhook event processing (distributed lease & atomic fulfillment)
 * 3. Coupon usage limits under concurrency (usageCount <= usageLimit and perUserLimit respected)
 * 4. Course lesson progress persistence (LessonProgress upsert & count accuracy)
 * 5. Purchase entitlement uniqueness / isolation across distinct customers
 */

import { Decimal } from "@prisma/client/runtime/library";
import {
  ProductType,
  PaymentStatus,
  DiscountType,
  LedgerType,
  ReferralStatus,
  Role,
  WebhookProvider,
  WithdrawalStatus,
} from "@prisma/client";
import { initTestContext, cleanupTestRun, sanitizeError, TestContext } from "./harness";
import {
  fulfillRazorpayPayment,
  checkAndRecordWebhookEvent,
  markWebhookEventStatus,
  handleRazorpayRefund,
  handleRazorpayDispute,
} from "../../lib/payment-fulfillment";
import {
  checkProductEntitlement,
  getUserAvailableBalance,
  processAdminWithdrawalAction,
  processReferralReward,
  reconcileReferralForPurchase,
  reconcilePendingReferrals,
  requestWithdrawal,
  verifyUserLedgerConsistency,
} from "../../lib/services";
import { WebhookEventStatus } from "@prisma/client";

interface CheckResult {
  id: number;
  name: string;
  passed: boolean;
  details: string;
}

const results: CheckResult[] = [];

function record(id: number, name: string, passed: boolean, details: string) {
  results.push({ id, name, passed: Boolean(passed), details });
  console.log(`  [${passed ? "PASS" : "FAIL"}] Check ${id}: ${name} — ${details}`);
}

export async function runPhase2HardeningIntegration(): Promise<boolean> {
  let ctx: TestContext | null = null;

  try {
    ctx = await initTestContext();
    const { prisma, runId, track } = ctx;

    console.log("Starting TradeGin Database-Backed Hardening Regression Suite...\n");

    // -------------------------------------------------------------------------
    // Setup common category, eBook, and Course
    // -------------------------------------------------------------------------
    const category = await prisma.category.create({
      data: {
        name: `Hardening Cat ${runId}`,
        slug: `cat-hard-${runId}`,
        active: true,
      },
    });
    track.category(category.id);

    const ebook = await prisma.ebook.create({
      data: {
        title: "Hardening Verification eBook",
        slug: `eb-hard-${runId}`,
        shortDescription: "Short test description",
        description: "Full test description for hardening verification",
        price: new Decimal("500.00"),
        active: true,
        categoryId: category.id,
      },
    });
    track.ebook(ebook.id);

    const course = await prisma.course.create({
      data: {
        title: "Hardening Verification Course",
        slug: `cs-hard-${runId}`,
        shortDescription: "Short course description",
        description: "Full course description for progress persistence",
        price: new Decimal("1000.00"),
        active: true,
        categoryId: category.id,
      },
    });
    track.course(course.id);

    const lesson1 = await prisma.courseLesson.create({
      data: {
        courseId: course.id,
        title: "Lesson 1",
        lessonOrder: 1,
        duration: "10:00",
      },
    });
    track.lesson(lesson1.id);

    const lesson2 = await prisma.courseLesson.create({
      data: {
        courseId: course.id,
        title: "Lesson 2",
        lessonOrder: 2,
        duration: "15:00",
      },
    });
    track.lesson(lesson2.id);

    // -------------------------------------------------------------------------
    // CHECK 1: Referral Commission Reconciliation for Missed Commission on PAID Purchase
    // -------------------------------------------------------------------------
    const referrer = await prisma.user.create({
      data: {
        name: "Reconcile Referrer",
        email: `${runId}_ref@integration.tradegin.local`,
        referralCode: `REF_${runId}_1`,
        role: Role.USER,
      },
    });
    track.user(referrer.id);

    const buyerMissed = await prisma.user.create({
      data: {
        name: "Missed Referral Buyer",
        email: `${runId}_missed_buyer@integration.tradegin.local`,
        referralCode: `BUY_${runId}_1`,
        referredById: referrer.id,
        role: Role.USER,
      },
    });
    track.user(buyerMissed.id);

    const pendingRef = await prisma.referral.create({
      data: {
        referrerId: referrer.id,
        referredUserId: buyerMissed.id,
        status: ReferralStatus.PENDING,
        rewardAmount: new Decimal(0),
      },
    });
    track.referral(pendingRef.id);

    // Simulate a purchase that transitioned to PAID while referral crediting transiently failed
    const missedOrderId = `order_${runId}_missed`;
    const missedPayId = `pay_${runId}_missed`;
    const paidMissedPurchase = await prisma.purchase.create({
      data: {
        userId: buyerMissed.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("500.00"),
        discountAmount: new Decimal("0.00"),
        finalPrice: new Decimal("500.00"),
        razorpayOrderId: missedOrderId,
        razorpayPaymentId: missedPayId,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(paidMissedPurchase.id);

    // Idempotent webhook / verify retry triggers automatic reconciliation
    const retryFulfill = await fulfillRazorpayPayment({
      razorpayOrderId: missedOrderId,
      razorpayPaymentId: missedPayId,
      expectedAmountPaise: 50000,
      currency: "INR",
      source: "WEBHOOK",
    });

    const healedSecondPass = await reconcileReferralForPurchase(paidMissedPurchase.id);
    const batchScan = await reconcilePendingReferrals(10);
    const refAfterHeal = await prisma.referral.findUnique({ where: { id: pendingRef.id } });
    const ledgerCredits = await prisma.earningsLedger.count({
      where: { referenceId: paidMissedPurchase.id, type: LedgerType.CREDIT },
    });
    const balanceAfterHeal = await getUserAvailableBalance(referrer.id);

    // Clean up audit log entries created during test
    await prisma.auditLog.deleteMany({
      where: { entityId: paidMissedPurchase.id },
    });

    record(
      1,
      "Referral Commission Reconciliation",
      retryFulfill.success === true &&
        retryFulfill.idempotent === true &&
        refAfterHeal?.status === ReferralStatus.REWARDED &&
        ledgerCredits === 1 &&
        balanceAfterHeal === 50 &&
        healedSecondPass === false &&
        batchScan.reconciled === 0,
      `Healed ₹${balanceAfterHeal} commission idempotently (ledgerCredits=${ledgerCredits}, secondPass=${healedSecondPass})`
    );

    // -------------------------------------------------------------------------
    // CHECK 2: Duplicate & Concurrent Webhook Event Processing
    // -------------------------------------------------------------------------
    const buyerConcurrent = await prisma.user.create({
      data: {
        name: "Concurrent Buyer",
        email: `${runId}_conc_buyer@integration.tradegin.local`,
        referralCode: `CONC_${runId}`,
        role: Role.USER,
      },
    });
    track.user(buyerConcurrent.id);

    const concOrderId = `order_${runId}_conc`;
    const concPayId = `pay_${runId}_conc`;
    const concPurchase = await prisma.purchase.create({
      data: {
        userId: buyerConcurrent.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("500.00"),
        discountAmount: new Decimal("0.00"),
        finalPrice: new Decimal("500.00"),
        razorpayOrderId: concOrderId,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    track.purchase(concPurchase.id);

    const concEventId = `evt_${runId}_conc`;
    track.webhookEvent(concEventId);

    // Two workers race to claim the same WebhookEvent simultaneously
    const [claimA, claimB] = await Promise.all([
      checkAndRecordWebhookEvent(WebhookProvider.RAZORPAY, concEventId, "payment.captured", "{}"),
      checkAndRecordWebhookEvent(WebhookProvider.RAZORPAY, concEventId, "payment.captured", "{}"),
    ]);

    const winnerClaim = claimA.shouldProcess ? claimA : claimB;
    const loserClaim = claimA.shouldProcess ? claimB : claimA;

    // Two concurrent fulfillment calls race on the same purchase
    const [fulfillA, fulfillB] = await Promise.all([
      fulfillRazorpayPayment({
        razorpayOrderId: concOrderId,
        razorpayPaymentId: concPayId,
        expectedAmountPaise: 50000,
        currency: "INR",
        source: "CLIENT_VERIFY",
      }),
      fulfillRazorpayPayment({
        razorpayOrderId: concOrderId,
        razorpayPaymentId: concPayId,
        expectedAmountPaise: 50000,
        currency: "INR",
        source: "WEBHOOK",
      }),
    ]);

    if (winnerClaim.eventRecordId && winnerClaim.claimToken) {
      await markWebhookEventStatus(
        winnerClaim.eventRecordId,
        WebhookEventStatus.PROCESSED,
        winnerClaim.claimToken
      );
    }

    const paidOrdersCount = await prisma.purchase.count({
      where: { razorpayOrderId: concOrderId, paymentStatus: PaymentStatus.PAID },
    });

    record(
      2,
      "Duplicate & Concurrent Webhook Processing",
      [claimA.shouldProcess, claimB.shouldProcess].filter(Boolean).length === 1 &&
        loserClaim.isRetryable === true &&
        fulfillA.success &&
        fulfillB.success &&
        ([fulfillA.idempotent, fulfillB.idempotent].filter(Boolean).length === 1) &&
        paidOrdersCount === 1,
      `Exactly 1 webhook worker won lease; 1 fulfillment transitioned PAID & 1 returned idempotent`
    );

    // -------------------------------------------------------------------------
    // CHECK 3: Coupon Usage Limits Under Concurrency
    // -------------------------------------------------------------------------
    const limitedCoupon = await prisma.coupon.create({
      data: {
        code: `LIM_${runId.slice(-8).toUpperCase()}`,
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("100.00"),
        usageLimit: 1, // Strict limit of 1 total redemption
        usageCount: 0,
        perUserLimit: 1,
        active: true,
      },
    });
    track.coupon(limitedCoupon.id);

    const cUser1 = await prisma.user.create({
      data: {
        name: "Coupon Racer 1",
        email: `${runId}_cpn1@integration.tradegin.local`,
        referralCode: `CPN1_${runId}`,
        role: Role.USER,
      },
    });
    const cUser2 = await prisma.user.create({
      data: {
        name: "Coupon Racer 2",
        email: `${runId}_cpn2@integration.tradegin.local`,
        referralCode: `CPN2_${runId}`,
        role: Role.USER,
      },
    });
    track.user(cUser1.id);
    track.user(cUser2.id);

    const cOrder1 = `order_${runId}_cpn1`;
    const cOrder2 = `order_${runId}_cpn2`;
    const p1 = await prisma.purchase.create({
      data: {
        userId: cUser1.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("500.00"),
        discountAmount: new Decimal("100.00"),
        finalPrice: new Decimal("400.00"),
        couponCode: limitedCoupon.code,
        razorpayOrderId: cOrder1,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    const p2 = await prisma.purchase.create({
      data: {
        userId: cUser2.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("500.00"),
        discountAmount: new Decimal("100.00"),
        finalPrice: new Decimal("400.00"),
        couponCode: limitedCoupon.code,
        razorpayOrderId: cOrder2,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    track.purchase(p1.id);
    track.purchase(p2.id);

    await Promise.all([
      fulfillRazorpayPayment({
        razorpayOrderId: cOrder1,
        razorpayPaymentId: `pay_${runId}_cpn1`,
        expectedAmountPaise: 40000,
        currency: "INR",
        source: "WEBHOOK",
      }),
      fulfillRazorpayPayment({
        razorpayOrderId: cOrder2,
        razorpayPaymentId: `pay_${runId}_cpn2`,
        expectedAmountPaise: 40000,
        currency: "INR",
        source: "WEBHOOK",
      }),
    ]);

    const couponAfterRace = await prisma.coupon.findUniqueOrThrow({
      where: { id: limitedCoupon.id },
    });
    const usageCountRows = await prisma.couponUsage.count({
      where: { couponId: limitedCoupon.id },
    });

    await prisma.auditLog.deleteMany({
      where: { entityId: { in: [p1.id, p2.id] } },
    });

    record(
      3,
      "Coupon Usage Limits Under Concurrency",
      couponAfterRace.usageCount === 1 && usageCountRows === 1,
      `usageLimit=1 enforced atomically under race: usageCount=${couponAfterRace.usageCount}, CouponUsage rows=${usageCountRows}`
    );

    // -------------------------------------------------------------------------
    // CHECK 4: Course Progress Persistence
    // -------------------------------------------------------------------------
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: buyerConcurrent.id, lessonId: lesson1.id } },
      update: { completed: true },
      create: { userId: buyerConcurrent.id, lessonId: lesson1.id, completed: true },
    });
    // Upsert again (idempotent update)
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: buyerConcurrent.id, lessonId: lesson1.id } },
      update: { completed: true },
      create: { userId: buyerConcurrent.id, lessonId: lesson1.id, completed: true },
    });

    const completedCount = await prisma.lessonProgress.count({
      where: {
        userId: buyerConcurrent.id,
        lessonId: { in: [lesson1.id, lesson2.id] },
        completed: true,
      },
    });

    await prisma.lessonProgress.deleteMany({
      where: { userId: buyerConcurrent.id },
    });

    record(
      4,
      "Course Progress Persistence",
      completedCount === 1,
      `Upserted LessonProgress cleanly without duplicates (completedCount=${completedCount} of 2 lessons)`
    );

    // -------------------------------------------------------------------------
    // CHECK 5: Purchase Entitlement Isolation & Uniqueness
    // -------------------------------------------------------------------------
    const outsider = await prisma.user.create({
      data: {
        name: "Unenrolled User",
        email: `${runId}_outsider@integration.tradegin.local`,
        referralCode: `OUT_${runId}`,
        role: Role.USER,
      },
    });
    track.user(outsider.id);

    const buyerEnt = await checkProductEntitlement({
      userId: buyerConcurrent.id,
      productIdOrSlug: ebook.id,
      productType: "EBOOK",
      userRole: Role.USER,
    });
    const outsiderEnt = await checkProductEntitlement({
      userId: outsider.id,
      productIdOrSlug: ebook.id,
      productType: "EBOOK",
      userRole: Role.USER,
    });
    const anonEnt = await checkProductEntitlement({
      userId: null,
      productIdOrSlug: ebook.id,
      productType: "EBOOK",
      userRole: null,
    });

    // Ensure duplicate razorpayPaymentId constraint is enforced at DB level
    let duplicatePaymentRejected = false;
    try {
      await prisma.purchase.create({
        data: {
          userId: outsider.id,
          productId: ebook.id,
          productType: ProductType.EBOOK,
          originalPrice: new Decimal("500.00"),
          finalPrice: new Decimal("500.00"),
          razorpayPaymentId: concPayId, // Duplicate payment ID!
          paymentStatus: PaymentStatus.PAID,
        },
      });
    } catch (err: unknown) {
      duplicatePaymentRejected = (err as { code?: string })?.code === "P2002";
    }

    record(
      5,
      "Purchase Entitlement Isolation & Payment ID Uniqueness",
      buyerEnt.hasAccess === true &&
        outsiderEnt.hasAccess === false &&
        anonEnt.hasAccess === false &&
        duplicatePaymentRejected === true,
      `Paid buyer allowed, outsider & anonymous blocked, duplicate razorpayPaymentId rejected (P2002)`
    );

    // -------------------------------------------------------------------------
    // CHECK 6: Concurrent Withdrawal Serialization & Atomic Fund Reservation
    // -------------------------------------------------------------------------
    const wdAdmin = await prisma.user.create({
      data: {
        name: "Withdrawal Admin",
        email: `${runId}_wdadmin@integration.tradegin.local`,
        referralCode: `WDADM_${runId}`,
        role: Role.ADMIN,
      },
    });
    const wdSeller = await prisma.user.create({
      data: {
        name: "Withdrawal Earner",
        email: `${runId}_wdearner@integration.tradegin.local`,
        referralCode: `WDERN_${runId}`,
        role: Role.USER,
      },
    });
    track.user(wdAdmin.id);
    track.user(wdSeller.id);

    const creditSeed = await prisma.earningsLedger.create({
      data: {
        userId: wdSeller.id,
        type: LedgerType.CREDIT,
        amount: new Decimal("800.00"),
        description: `Verified referral seed (${runId})`,
        referenceId: `seed_${runId}`,
      },
    });
    track.earningsLedger(creditSeed.id);

    const [raceA, raceB] = await Promise.all([
      requestWithdrawal(wdSeller.id, 600, "earner1@okicici"),
      requestWithdrawal(wdSeller.id, 600, "earner1@okicici"),
    ]);

    const raceSuccesses = [raceA, raceB].filter((r) => r.success);
    const raceFailures = [raceA, raceB].filter((r) => !r.success);
    if (raceSuccesses[0]?.withdrawal?.id) {
      track.withdrawal(raceSuccesses[0].withdrawal.id);
    }

    const balAfterRequest = await getUserAvailableBalance(wdSeller.id);
    const wdCountAfterRace = await prisma.withdrawal.count({ where: { userId: wdSeller.id } });

    record(
      6,
      "Concurrent Withdrawal Serialization & Fund Reservation",
      raceSuccesses.length === 1 &&
        raceFailures.length === 1 &&
        wdCountAfterRace === 1 &&
        balAfterRequest === 200,
      `1/2 concurrent requests succeeded, 1 blocked, balance atomically reserved to ₹${balAfterRequest}`
    );

    // -------------------------------------------------------------------------
    // CHECK 7: Admin Rejection Idempotent Fund Release (DEBIT_REVERSAL)
    // -------------------------------------------------------------------------
    const firstWdId = raceSuccesses[0].withdrawal.id as string;

    const [rej1, rej2] = await Promise.all([
      processAdminWithdrawalAction({
        withdrawalId: firstWdId,
        adminUserId: wdAdmin.id,
        action: "REJECT",
        reason: "Incorrect beneficiary name",
      }),
      processAdminWithdrawalAction({
        withdrawalId: firstWdId,
        adminUserId: wdAdmin.id,
        action: "REJECT",
        reason: "Duplicate reject attempt",
      }),
    ]);

    const rejSuccessCount = [rej1, rej2].filter((r) => r.success).length;
    const balAfterReject = await getUserAvailableBalance(wdSeller.id);
    const reversalCount = await prisma.earningsLedger.count({
      where: { userId: wdSeller.id, referenceId: firstWdId, type: LedgerType.DEBIT_REVERSAL },
    });
    const creditOnlyAgg = await prisma.earningsLedger.aggregate({
      where: { userId: wdSeller.id, type: LedgerType.CREDIT },
      _sum: { amount: true },
    });

    record(
      7,
      "Withdrawal Rejection Single Release & Zero Double-Refund",
      rejSuccessCount === 1 &&
        reversalCount === 1 &&
        balAfterReject === 800 &&
        Number(creditOnlyAgg._sum.amount ?? 0) === 800,
      `Concurrent double-reject yielded exactly 1 DEBIT_REVERSAL; balance restored to ₹${balAfterReject} without inflating CREDIT earnings`
    );

    // -------------------------------------------------------------------------
    // CHECK 8: Two-Step Manual Workflow, Self-Approval Block & UTR Guards
    // -------------------------------------------------------------------------
    const secondReq = await requestWithdrawal(wdSeller.id, 500, "earner.verified@okhdfcbank");
    if (secondReq.withdrawal?.id) track.withdrawal(secondReq.withdrawal.id);
    const secondWdId = secondReq.withdrawal.id as string;

    // Self-approval attempt (grant temporary admin role? Or test admin creating own withdrawal)
    const selfCredit = await prisma.earningsLedger.create({
      data: {
        userId: wdAdmin.id,
        type: LedgerType.CREDIT,
        amount: new Decimal("700.00"),
        description: `Admin self test seed (${runId})`,
        referenceId: `self_${runId}`,
      },
    });
    track.earningsLedger(selfCredit.id);
    const adminOwnReq = await requestWithdrawal(wdAdmin.id, 500, "selfadmin@okaxis");
    if (adminOwnReq.withdrawal?.id) track.withdrawal(adminOwnReq.withdrawal.id);
    const selfApproveBlocked = await processAdminWithdrawalAction({
      withdrawalId: adminOwnReq.withdrawal.id,
      adminUserId: wdAdmin.id,
      action: "APPROVE",
    });

    // Cannot mark PAID straight from PENDING
    const skipApproveBlocked = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "MARK_PAID",
      reference: `UTR_${runId.slice(-10).toUpperCase()}_EARLY`,
    });

    // Step 1: PENDING -> APPROVED
    const stepApprove = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "APPROVE",
    });
    // Double approve blocked
    const dupApprove = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "APPROVE",
    });

    // Reject placeholder UTR
    const badUtr = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "MARK_PAID",
      reference: "test",
    });

    // Step 2: APPROVED -> COMPLETED with valid UTR
    const validUtr = `UTR${runId.replace(/[^A-Za-z0-9]/g, "").slice(-12).toUpperCase()}`;
    const stepPaid = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "MARK_PAID",
      reference: validUtr,
    });

    // Double payment blocked
    const dupPaid = await processAdminWithdrawalAction({
      withdrawalId: secondWdId,
      adminUserId: wdAdmin.id,
      action: "MARK_PAID",
      reference: `${validUtr}_2`,
    });

    // Duplicate UTR across withdrawals blocked (using adminOwnReq approved by another admin wdSeller promoted? Wait: test with third admin!)
    const wdAdmin2 = await prisma.user.create({
      data: {
        name: "Second Admin",
        email: `${runId}_wdadmin2@integration.tradegin.local`,
        referralCode: `WDADM2_${runId}`,
        role: Role.ADMIN,
      },
    });
    track.user(wdAdmin2.id);
    await processAdminWithdrawalAction({
      withdrawalId: adminOwnReq.withdrawal.id,
      adminUserId: wdAdmin2.id,
      action: "APPROVE",
    });
    const dupUtrBlocked = await processAdminWithdrawalAction({
      withdrawalId: adminOwnReq.withdrawal.id,
      adminUserId: wdAdmin2.id,
      action: "MARK_PAID",
      reference: validUtr,
    });

    const settledRow = await prisma.withdrawal.findUnique({ where: { id: secondWdId } });
    const auditActionsCount = await prisma.auditLog.count({
      where: { entityType: "Withdrawal", entityId: secondWdId },
    });

    record(
      8,
      "Two-Step Workflow, Self-Approval Block & UTR Guards",
      secondReq.success &&
        !selfApproveBlocked.success &&
        selfApproveBlocked.statusCode === 403 &&
        !skipApproveBlocked.success &&
        stepApprove.success &&
        !dupApprove.success &&
        !badUtr.success &&
        stepPaid.success &&
        settledRow?.status === WithdrawalStatus.COMPLETED &&
        settledRow?.adminNotes === validUtr &&
        !dupPaid.success &&
        !dupUtrBlocked.success &&
        auditActionsCount >= 3,
      `Self-approve 403 blocked, skip-approve blocked, double-approve/pay/UTR blocked, UTR persisted & ${auditActionsCount} AuditLog rows written`
    );

    // -------------------------------------------------------------------------
    // CHECK 9: Refund & Referral Reversal Interaction Blocks Invalid Payouts
    // -------------------------------------------------------------------------
    // wdSeller currently has ₹800 - ₹500 (paid) = ₹300 available.
    // Simulate a ₹600 refund CREDIT_REVERSAL on wdSeller -> net balance becomes -₹300!
    const refBuyer = await prisma.user.create({
      data: {
        name: "Refunded Referred Buyer",
        email: `${runId}_refbuyer@integration.tradegin.local`,
        referralCode: `RFBUY_${runId}`,
        role: Role.USER,
      },
    });
    track.user(refBuyer.id);

    const refPurchase = await prisma.purchase.create({
      data: {
        userId: refBuyer.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("600.00"),
        finalPrice: new Decimal("600.00"),
        razorpayOrderId: `ord_ref_${runId}`,
        razorpayPaymentId: `pay_ref_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(refPurchase.id);
    const refRecord = await prisma.referral.create({
      data: {
        referrerId: wdSeller.id,
        referredUserId: refBuyer.id,
        purchaseId: refPurchase.id,
        rewardAmount: new Decimal("600.00"),
        status: ReferralStatus.REWARDED,
        rewardedAt: new Date(),
      },
    });
    track.referral(refRecord.id);

    const rfndId = `rfnd_wd_${runId}`;
    track.refundRecord(rfndId);
    await handleRazorpayRefund({
      razorpayPaymentId: `pay_ref_${runId}`,
      refundId: rfndId,
      refundAmountPaise: 60000,
    });

    const netAfterRefund = await getUserAvailableBalance(wdSeller.id);
    const blockedPostRefundWd = await requestWithdrawal(wdSeller.id, 500, "earner.verified@okhdfcbank");

    record(
      9,
      "Refund Reversal Adjusts Withdrawable Balance & Blocks Deficit Payout",
      netAfterRefund < 0 && !blockedPostRefundWd.success && blockedPostRefundWd.code === "INSUFFICIENT_BALANCE",
      `Refund reversal reduced net ledger to ₹${netAfterRefund}; withdrawal attempt cleanly blocked (${blockedPostRefundWd.code})`
    );

    // Cleanup Settings toggle safe invariant check (Check 10): withdrawals_enabled defaults false when absent/false
    const wdFlag = await prisma.platformSetting.findUnique({ where: { key: "withdrawals_enabled" } });
    record(
      10,
      "Safe-Off Default PlatformSetting Preserved",
      !wdFlag || wdFlag.value === "false",
      `withdrawals_enabled on DB is '${wdFlag?.value ?? "(unset -> fail-closed false)"}'`
    );

    // -------------------------------------------------------------------------
    // CHECK 11: Initiated / Uncertain Payout Reconciliation & Dual-Admin Auth
    // -------------------------------------------------------------------------
    const reconEarner = await prisma.user.create({
      data: {
        name: "Reconciliation Test Earner",
        email: `${runId}_recon@integration.tradegin.local`,
        referralCode: `RECON_${runId}`,
        role: Role.USER,
      },
    });
    track.user(reconEarner.id);

    const reconSeed = await prisma.earningsLedger.create({
      data: {
        userId: reconEarner.id,
        type: LedgerType.CREDIT,
        amount: new Decimal("1500.00"),
        description: `Verified earnings seed (${runId})`,
        referenceId: `seed_recon_${runId}`,
      },
    });
    track.earningsLedger(reconSeed.id);

    const reconReq = await requestWithdrawal(reconEarner.id, 1000, "recon.user@okaxis");
    if (reconReq.withdrawal?.id) track.withdrawal(reconReq.withdrawal.id);
    const reconWdId = reconReq.withdrawal.id as string;

    await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin.id,
      action: "APPROVE",
    });

    const autoRejectApproved = await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin.id,
      action: "REJECT",
      reason: "Attempt skip reconciliation on approved",
    });

    const markInitiated = await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin.id,
      action: "MARK_INITIATED",
      reason: "NEFT batch initiated on HDFC Corporate",
    });

    const autoRejectProcessing = await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin2.id,
      action: "REJECT",
      reason: "Attempt auto reject while bank payout is processing",
    });

    const initiatorSelfReconcile = await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin.id,
      action: "RECONCILE_RELEASE",
      reconciliationRef: `STMT-${runId.slice(-8).toUpperCase()}`,
      reason: "Bank statement confirmed NEFT return U30",
      bankVerifiedFailed: true,
    });

    const secondAdminReconcile = await processAdminWithdrawalAction({
      withdrawalId: reconWdId,
      adminUserId: wdAdmin2.id,
      action: "RECONCILE_RELEASE",
      reconciliationRef: `STMT-${runId.slice(-8).toUpperCase()}`,
      reason: "Second admin verified bank statement shows NEFT failed and credited back",
      bankVerifiedFailed: true,
    });

    const balAfterRecon = await getUserAvailableBalance(reconEarner.id);
    record(
      11,
      "Initiated Payout Auto-Rejection Blocked & Dual-Admin Reconciliation Verified",
      !autoRejectApproved.success &&
        autoRejectApproved.code === "RECONCILIATION_REQUIRED" &&
        markInitiated.success &&
        markInitiated.withdrawal.status === WithdrawalStatus.PROCESSING &&
        !autoRejectProcessing.success &&
        autoRejectProcessing.code === "RECONCILIATION_REQUIRED" &&
        !initiatorSelfReconcile.success &&
        initiatorSelfReconcile.code === "DUAL_AUTHORIZATION_REQUIRED" &&
        secondAdminReconcile.success &&
        balAfterRecon === 1500,
      `Plain REJECT blocked on APPROVED & PROCESSING; initiator self-release blocked (403); second admin reconciled release -> balance ₹${balAfterRecon}`
    );

    // -------------------------------------------------------------------------
    // CHECK 12: Cross-Scenario Double-Entry Ledger Consistency & Retry Locking
    // -------------------------------------------------------------------------
    // Queue another active withdrawal (pending ₹500) so reconEarner has:
    // +1500 credit, -1000 debit (reconciled +1000 debit_reversal), -500 pending debit -> ₹1000 available
    const activePendingReq = await requestWithdrawal(reconEarner.id, 500, "recon.user@okaxis");
    if (activePendingReq.withdrawal?.id) track.withdrawal(activePendingReq.withdrawal.id);

    // Race duplicate processReferralReward retries concurrently on an already-rewarded or eligible purchase
    const retryBuyer = await prisma.user.create({
      data: {
        name: "Concurrent Retry Buyer",
        email: `${runId}_retrybuyer@integration.tradegin.local`,
        referralCode: `RTRYB_${runId}`,
        referredById: reconEarner.id,
        role: Role.USER,
      },
    });
    track.user(retryBuyer.id);
    const retryPurchase = await prisma.purchase.create({
      data: {
        userId: retryBuyer.id,
        productId: course.id,
        productType: ProductType.COURSE,
        originalPrice: new Decimal("1000.00"),
        finalPrice: new Decimal("1000.00"),
        razorpayOrderId: `ord_retry_${runId}`,
        razorpayPaymentId: `pay_retry_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(retryPurchase.id);

    await Promise.all([
      processReferralReward(retryBuyer.id, retryPurchase.id, "COURSE", 1000),
      processReferralReward(retryBuyer.id, retryPurchase.id, "COURSE", 1000),
      reconcileReferralForPurchase(retryPurchase.id),
    ]);

    const retryCreditCount = await prisma.earningsLedger.count({
      where: { referenceId: retryPurchase.id, type: LedgerType.CREDIT },
    });

    const [wdSellerConsistency, reconConsistency, adminConsistency] = await Promise.all([
      verifyUserLedgerConsistency(wdSeller.id),
      verifyUserLedgerConsistency(reconEarner.id),
      verifyUserLedgerConsistency(wdAdmin.id),
    ]);

    record(
      12,
      "Ledger Consistency Across Credits, Reversals, Withdrawals & Retries",
      retryCreditCount === 1 &&
        wdSellerConsistency.consistent &&
        reconConsistency.consistent &&
        adminConsistency.consistent &&
        reconConsistency.summary.reservedActiveWithdrawals === 500,
      `Concurrent reward retries created strictly 1 CREDIT; double-entry verified consistent (wdSeller=${wdSellerConsistency.summary.rawLedgerBalance}, recon=${reconConsistency.summary.rawLedgerBalance}, admin=${adminConsistency.summary.rawLedgerBalance})`
    );

    // -------------------------------------------------------------------------
    // CHECK 13: Real PostgreSQL Refund-While-Pending Deficit Guard (409 REFUND_DEFICIT_DETECTED)
    // -------------------------------------------------------------------------
    const pendingRefundReferrer = await prisma.user.create({
      data: {
        name: "Pending Refund Referrer",
        email: `${runId}_pendref_referrer@integration.tradegin.local`,
        referralCode: `PENDREF_${runId}`,
        role: Role.USER,
      },
    });
    const pendingRefundBuyer = await prisma.user.create({
      data: {
        name: "Pending Refund Buyer",
        email: `${runId}_pendref_buyer@integration.tradegin.local`,
        referralCode: `PENDBUY_${runId}`,
        referredById: pendingRefundReferrer.id,
        role: Role.USER,
      },
    });
    track.user(pendingRefundReferrer.id);
    track.user(pendingRefundBuyer.id);

    const pendRefPurchase = await prisma.purchase.create({
      data: {
        userId: pendingRefundBuyer.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("500.00"),
        finalPrice: new Decimal("500.00"),
        razorpayOrderId: `ord_pendref_${runId}`,
        razorpayPaymentId: `pay_pendref_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(pendRefPurchase.id);

    await processReferralReward(pendingRefundBuyer.id, pendRefPurchase.id, "EBOOK", 500);
    const pendRefCredits = await prisma.earningsLedger.findMany({
      where: { userId: pendingRefundReferrer.id },
      select: { id: true, amount: true },
    });
    for (const row of pendRefCredits) track.earningsLedger(row.id);

    const creditedAmt = Number(pendRefCredits[0]?.amount ?? 0);
    // Ensure credited amount meets minimum withdrawal threshold for this test (seed shortfall if < 500)
    if (creditedAmt < 500) {
      const topup = await prisma.earningsLedger.create({
        data: {
          userId: pendingRefundReferrer.id,
          type: LedgerType.CREDIT,
          amount: new Decimal(500 - creditedAmt),
          description: `Shortfall seed (${runId})`,
          referenceId: `seed_pr_${runId}`,
        },
      });
      track.earningsLedger(topup.id);
    }

    const pendWd = await requestWithdrawal(pendingRefundReferrer.id, 500, "pendref@okicici");
    if (pendWd.withdrawal?.id) track.withdrawal(pendWd.withdrawal.id);

    // Full refund reverses the purchase's referral commission while withdrawal is PENDING
    const pendRefundRes = await handleRazorpayRefund({
      razorpayPaymentId: `pay_pendref_${runId}`,
      refundId: `rfnd_pendref_${runId}`,
      refundAmountPaise: 50000,
    });

    const approveBlocked = pendWd.withdrawal?.id
      ? await processAdminWithdrawalAction({
          withdrawalId: pendWd.withdrawal.id,
          adminUserId: wdAdmin.id,
          action: "APPROVE",
        })
      : { success: false, statusCode: 0, code: "NO_WD" };

    const rejectOnDeficit = pendWd.withdrawal?.id
      ? await processAdminWithdrawalAction({
          withdrawalId: pendWd.withdrawal.id,
          adminUserId: wdAdmin.id,
          action: "REJECT",
          reason: "Rejected due to buyer full refund referral clawback",
        })
      : { success: false };

    const pendRefConsistency = await verifyUserLedgerConsistency(pendingRefundReferrer.id);

    record(
      13,
      "PostgreSQL Refund-While-Pending Deficit Guard & Release",
      pendRefundRes.success &&
        !approveBlocked.success &&
        approveBlocked.statusCode === 409 &&
        approveBlocked.code === "REFUND_DEFICIT_DETECTED" &&
        rejectOnDeficit.success &&
        pendRefConsistency.consistent &&
        pendRefConsistency.summary.rawLedgerBalance >= 0,
      `APPROVE rejected with 409 REFUND_DEFICIT_DETECTED; REJECT offset deficit cleanly (finalBal=₹${pendRefConsistency.summary.rawLedgerBalance})`
    );

    // -------------------------------------------------------------------------
    // CHECK 14: Real PostgreSQL Chargeback / Dispute Lost Revocation & Idempotency
    // -------------------------------------------------------------------------
    const dispCoupon = await prisma.coupon.create({
      data: {
        code: `DISP_${runId}`.toUpperCase(),
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("100.00"),
        usageLimit: 5,
        perUserLimit: 1,
        usageCount: 1,
        active: true,
      },
    });
    track.coupon(dispCoupon.id);

    const dispReferrer = await prisma.user.create({
      data: {
        name: "Dispute Referrer",
        email: `${runId}_dispref@integration.tradegin.local`,
        referralCode: `DSPR_${runId}`,
        role: Role.USER,
      },
    });
    const dispBuyer = await prisma.user.create({
      data: {
        name: "Dispute Buyer",
        email: `${runId}_dispbuy@integration.tradegin.local`,
        referralCode: `DSPB_${runId}`,
        referredById: dispReferrer.id,
        role: Role.USER,
      },
    });
    track.user(dispReferrer.id);
    track.user(dispBuyer.id);

    const dispPurchase = await prisma.purchase.create({
      data: {
        userId: dispBuyer.id,
        productId: course.id,
        productType: ProductType.COURSE,
        originalPrice: new Decimal("1000.00"),
        finalPrice: new Decimal("900.00"),
        couponCode: dispCoupon.code,
        razorpayOrderId: `ord_disp_${runId}`,
        razorpayPaymentId: `pay_disp_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(dispPurchase.id);
    await prisma.couponUsage.create({
      data: {
        couponId: dispCoupon.id,
        userId: dispBuyer.id,
        purchaseId: dispPurchase.id,
      },
    });

    await processReferralReward(dispBuyer.id, dispPurchase.id, "COURSE", 900);

    const dispOpen = await handleRazorpayDispute({
      disputeId: `disp_${runId}`,
      razorpayPaymentId: `pay_disp_${runId}`,
      amountPaise: 90000,
      status: "created",
      reasonCode: "fraud",
    });
    const accessDuringOpen = await checkProductEntitlement({
      userId: dispBuyer.id,
      productIdOrSlug: course.id,
      productType: "COURSE",
    });

    const [dispLostA, dispLostB] = await Promise.all([
      handleRazorpayDispute({
        disputeId: `disp_${runId}`,
        razorpayPaymentId: `pay_disp_${runId}`,
        amountPaise: 90000,
        status: "lost",
        reasonCode: "fraud",
      }),
      handleRazorpayDispute({
        disputeId: `disp_${runId}`,
        razorpayPaymentId: `pay_disp_${runId}`,
        amountPaise: 90000,
        status: "lost",
        reasonCode: "fraud",
      }),
    ]);

    const accessAfterLost = await checkProductEntitlement({
      userId: dispBuyer.id,
      productIdOrSlug: course.id,
      productType: "COURSE",
    });
    const dispPurchaseAfter = await prisma.purchase.findUnique({ where: { id: dispPurchase.id } });
    const dispRefundCount = await prisma.refundRecord.count({ where: { purchaseId: dispPurchase.id } });
    const dispCouponAfter = await prisma.coupon.findUnique({ where: { id: dispCoupon.id } });
    const dispReferralAfter = await prisma.referral.findUnique({ where: { purchaseId: dispPurchase.id } });
    const dispConsistency = await verifyUserLedgerConsistency(dispReferrer.id);

    record(
      14,
      "PostgreSQL Chargeback / Dispute Lost Idempotency & Revocation",
      dispOpen.success &&
        accessDuringOpen.hasAccess &&
        dispLostA.success &&
        dispLostB.success &&
        !accessAfterLost.hasAccess &&
        dispPurchaseAfter?.paymentStatus === PaymentStatus.REFUNDED &&
        dispRefundCount === 1 &&
        dispCouponAfter?.usageCount === 0 &&
        dispReferralAfter?.status === ReferralStatus.REVERSED &&
        dispConsistency.consistent &&
        dispConsistency.summary.rawLedgerBalance === 0,
      `Dispute opened kept access; concurrent lost chargeback recorded 1 RefundRecord, revoked entitlement, restored coupon, & clawed back referral cleanly`
    );

    const allPassed = results.every((r) => r.passed);
    console.log("\n=================================================");
    console.log(
      `Phase 2 Hardening Integration: ${results.filter((r) => r.passed).length}/${results.length} PASSED`
    );
    console.log("=================================================");
    return allPassed;
  } catch (err: unknown) {
    console.error(
      "\nFATAL PHASE 2 INTEGRATION ERROR (sanitized):",
      sanitizeError((err as Error)?.message || String(err))
    );
    return false;
  } finally {
    if (ctx) {
      await cleanupTestRun(ctx);
    }
  }
}

if (require.main === module) {
  runPhase2HardeningIntegration()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error(sanitizeError(String(err)));
      process.exit(1);
    });
}
