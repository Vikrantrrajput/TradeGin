import { fulfillRazorpayPayment } from "../lib/payment-fulfillment";
import { createDevPurchase, getDevPurchaseByOrderId } from "../lib/dev-store";
import * as services from "../lib/services";
import { prisma } from "../lib/db";

process.env.DATABASE_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
process.env.RAZORPAY_KEY_SECRET = "test_key_secret_1234567890abcdef";
process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_abcdef123456";
(process.env as any).NODE_ENV = "test";

async function runRegressionSuite() {
  console.log("=============================================================");
  console.log(" TradeGin — Payment Fulfillment & Referral Resilience Regression");
  console.log("=============================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(desc: string, cond: boolean) {
    if (cond) {
      console.log(`✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${desc}`);
      failed++;
    }
  }

  // TEST 1: Referral processing failure does NOT fail customer payment fulfillment
  console.log("Test 1: Ensuring referral failure does not abort paid customer purchase...");
  const orderId1 = `order_reg_1_${Date.now()}`;
  const paymentId1 = `pay_reg_1_${Date.now()}`;

  createDevPurchase({
    userId: "buyer_reg_1",
    productId: "prod_1",
    productType: "EBOOK",
    originalPrice: 10,
    discountAmount: 0,
    finalPrice: 10,
    paymentStatus: "PENDING",
    razorpayOrderId: orderId1,
    razorpayPaymentId: null,
    stripePaymentId: orderId1,
    stripeSessionId: orderId1,
  });

  // Mock prisma.referral.update to throw an error simulating transaction timeout or failure
  const originalReferralUpdate = prisma.referral.update;
  (prisma.referral.update as any) = async () => {
    throw new Error(
      "Invalid prisma.referral.update() invocation: Transaction API error: Transaction not found. Transaction ID is invalid, refers to an old closed transaction"
    );
  };

  try {
    const res = await fulfillRazorpayPayment({
      razorpayOrderId: orderId1,
      razorpayPaymentId: paymentId1,
      expectedUserId: "buyer_reg_1",
      source: "CLIENT_VERIFY",
    });

    assert("Payment fulfillment returns success: true despite referral error", res.success === true);
    assert("Purchase ID returned in fulfillment result", Boolean(res.purchaseId));

    const updatedPurchase = getDevPurchaseByOrderId(orderId1);
    assert("Purchase status transitioned to PAID", updatedPurchase?.paymentStatus === "PAID");
    assert("Payment ID saved on purchase record", updatedPurchase?.razorpayPaymentId === paymentId1);
  } finally {
    (prisma.referral.update as any) = originalReferralUpdate;
  }

  // TEST 2: Idempotency under concurrent execution (Webhook and Client Verify)
  console.log("\nTest 2: Testing concurrent client verify and webhook fulfillment...");
  const orderId2 = `order_reg_2_${Date.now()}`;
  const paymentId2 = `pay_reg_2_${Date.now()}`;

  createDevPurchase({
    userId: "buyer_reg_2",
    productId: "prod_2",
    productType: "EBOOK",
    originalPrice: 10,
    discountAmount: 0,
    finalPrice: 10,
    paymentStatus: "PENDING",
    razorpayOrderId: orderId2,
    razorpayPaymentId: null,
    stripePaymentId: orderId2,
    stripeSessionId: orderId2,
  });

  const [resClient, resWebhook] = await Promise.all([
    fulfillRazorpayPayment({
      razorpayOrderId: orderId2,
      razorpayPaymentId: paymentId2,
      expectedUserId: "buyer_reg_2",
      source: "CLIENT_VERIFY",
    }),
    fulfillRazorpayPayment({
      razorpayOrderId: orderId2,
      razorpayPaymentId: paymentId2,
      expectedUserId: "buyer_reg_2",
      source: "WEBHOOK",
    }),
  ]);

  assert("Both concurrent calls return success: true", resClient.success && resWebhook.success);
  assert(
    "At least one call is marked idempotent / alreadyCompleted",
    resClient.idempotent === true || resWebhook.idempotent === true
  );

  const purchase2 = getDevPurchaseByOrderId(orderId2);
  assert("Purchase record status is PAID", purchase2?.paymentStatus === "PAID");

  // TEST 3: Duplicate webhook replay does not re-fulfill
  console.log("\nTest 3: Testing duplicate webhook replay protection...");
  const replayRes = await fulfillRazorpayPayment({
    razorpayOrderId: orderId2,
    razorpayPaymentId: paymentId2,
    expectedUserId: "buyer_reg_2",
    source: "WEBHOOK",
  });

  assert("Replayed webhook returns success: true", replayRes.success === true);
  assert("Replayed webhook is identified as idempotent", replayRes.idempotent === true);

  console.log("\n=============================================================");
  console.log(` Regression Suite Completed: ${passed} PASSED, ${failed} FAILED`);
  console.log("=============================================================");

  if (failed > 0) process.exit(1);
}

runRegressionSuite().catch((err) => {
  console.error("FATAL ERROR in regression suite:", err);
  process.exit(1);
});
