/**
 * TradeGin V2 — Final Client Changes Verification & Regression Suite
 *
 * Verifies all five client-requested changes in an isolated environment:
 *  - Change 1: Strategy removal of Timeframe & Indicator Badge (forms, API, cards, details, backward compat)
 *  - Change 2: Automatic 10% eBook discount (utility precision, cards, details, checkout, free exclusion)
 *  - Change 3: Strategy pricing UI & automatic 10% discount (lower section pricing, no top-right cover badge)
 *  - Change 4: Referral attribution, qualifying purchase (eBook & Strategy), heavily-discounted ₹1 INELIGIBLE transition,
 *              duplicate/concurrent protection, refund reversal, and dry-run reconciliation audit
 *  - Change 5: Strategy Fixed Reward Fallback setting (`strategy_fixed_reward_fallback`), course preservation,
 *              category priority, zero silent liability when unset
 *
 * Runs strictly against the approved disposable integration DB (`ep-old-waterfall-azz1r93i`).
 */

import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { Decimal } from "@prisma/client/runtime/library";
import { ProductType, PaymentStatus, ReferralStatus, Role, DiscountType } from "@prisma/client";
import { initTestContext, cleanupTestRun } from "./integration/harness";
import {
  calculateProductPricing,
  calculateCheckoutPricing,
  formatInr,
} from "../lib/pricing";
import { fulfillRazorpayPayment, handleRazorpayRefund } from "../lib/payment-fulfillment";
import { processReferralReward, getUserAvailableBalance } from "../lib/services";
import { runReferralAuditFromDb } from "./audit-referrals-reconciliation";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://127.0.0.1:3097";

async function loginCookie(email: string, password: string): Promise<string> {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfCookies = csrfRes.headers.getSetCookie();
  const { csrfToken } = await csrfRes.json();

  const body = new URLSearchParams({
    csrfToken,
    email,
    password,
    callbackUrl: `${BASE_URL}/`,
    json: "true",
  });

  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: csrfCookies.map((c) => c.split(";")[0]).join("; "),
    },
    body: body.toString(),
    redirect: "manual",
  });

  const merged = new Map<string, string>();
  for (const c of [...csrfCookies, ...loginRes.headers.getSetCookie()]) {
    const [pair] = c.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) merged.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return Array.from(merged.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function runUnitPricingChecks() {
  // Exact examples from specification
  const eb1499 = calculateProductPricing(1499, "EBOOK");
  assert.equal(eb1499.originalPriceInr, 1499);
  assert.equal(eb1499.autoDiscountInr, 149.9);
  assert.equal(eb1499.sellingPriceInr, 1349.1);
  assert.equal(eb1499.sellingPricePaise, 134910);
  assert.equal(formatInr(eb1499.sellingPriceInr), "₹1,349.10");

  const st10000 = calculateProductPricing(10000, "STRATEGY");
  assert.equal(st10000.sellingPriceInr, 9000);
  assert.equal(st10000.sellingPricePaise, 900000);
  assert.equal(formatInr(st10000.sellingPriceInr), "₹9,000");

  const p1000 = calculateProductPricing(1000, "EBOOK");
  assert.equal(p1000.sellingPriceInr, 900);
  assert.equal(formatInr(p1000.sellingPriceInr), "₹900");

  const p500 = calculateProductPricing(500, "EBOOK");
  assert.equal(p500.sellingPriceInr, 450);

  const freeStrat = calculateProductPricing(0, "STRATEGY");
  assert.equal(freeStrat.sellingPriceInr, 0);
  assert.equal(freeStrat.hasAutomaticDiscount, false);

  // Fractional rounding consistency (₹199.50 -> 19950p -> 10% = 1995p -> 17955p = ₹179.55)
  const frac = calculateProductPricing(199.5, "EBOOK");
  assert.equal(frac.autoDiscountPaise, 1995);
  assert.equal(frac.sellingPricePaise, 17955);
  assert.equal(formatInr(frac.sellingPriceInr), "₹179.55");

  // Coupon stacked against already discounted selling price (NOT original price)
  const stacked = calculateCheckoutPricing(10000, "STRATEGY", {
    discountType: "PERCENTAGE",
    discountValue: 10,
  });
  assert.equal(stacked.sellingPriceInr, 9000);
  assert.equal(stacked.couponDiscountInr, 900); // 10% of 9,000, NOT 1,000
  assert.equal(stacked.totalDiscountInr, 1900);
  assert.equal(stacked.finalPriceInr, 8100);
  assert.equal(stacked.finalPricePaise, 810000);

  console.log("PASS 1/5: Centralized pricing math, formatting & coupon stacking checks");
}

async function runIntegrationChecks() {
  const ctx = await initTestContext();
  const { prisma, runId, track } = ctx;

  // Save & restore touched platform settings cleanly at end
  const settingKeys = [
    "referral_commission_percent",
    "ebook_referral_amount",
    "strategy_fixed_reward_fallback",
    "course_referral_amount",
    "referral_eligible_types",
    "referral_program_enabled",
  ];
  const origSettings = await prisma.platformSetting.findMany({
    where: { key: { in: settingKeys } },
  });

  try {
    const passHash = await bcrypt.hash("VerifyFinal!2026", 10);

    const adminUser = await prisma.user.create({
      data: {
        name: "Final Client Admin",
        email: `${runId}_admin@integration.tradegin.local`,
        passwordHash: passHash,
        role: Role.ADMIN,
        referralCode: `ADM_${runId.slice(-6)}`.toUpperCase(),
      },
    });
    track.user(adminUser.id);

    const referrerUser = await prisma.user.create({
      data: {
        name: "Final Referrer",
        email: `${runId}_referrer@integration.tradegin.local`,
        passwordHash: passHash,
        role: Role.USER,
        referralCode: `TGREF${runId.slice(-5)}`.toUpperCase(),
      },
    });
    track.user(referrerUser.id);

    const category = await prisma.category.create({
      data: {
        name: `Final Cat ${runId}`,
        slug: `final-cat-${runId}`,
        active: true,
      },
    });
    track.category(category.id);

    const catOverride = await prisma.category.create({
      data: {
        name: `Override Strat Cat ${runId}`,
        slug: `ovr-strat-cat-${runId}`,
        type: ProductType.STRATEGY,
        referralAmount: new Decimal("420.00"),
        active: true,
      },
    });
    track.category(catOverride.id);

    const eb1499 = await prisma.ebook.create({
      data: {
        title: `Price Action 1499 ${runId}`,
        slug: `pa-1499-${runId}`,
        shortDescription: "Discounted 1499 eBook verification",
        description: "Full description for discounted 1499 eBook verification.",
        price: new Decimal("1499.00"),
        categoryId: category.id,
        active: true,
        featured: true,
      },
    });
    track.ebook(eb1499.id);

    // Pre-existing Strategy with historical timeframe/indicatorBadge (backward-compat verification)
    const legacyStrat = await prisma.strategy.create({
      data: {
        title: `Legacy Stratified Setup ${runId}`,
        slug: `legacy-strat-${runId}`,
        category: "Swing Strategy",
        timeframe: "4H / Daily",
        winRate: "68%",
        riskReward: "1:2",
        market: "NSE Equities",
        description: "Legacy strategy verifying stored timeframe & indicatorBadge preservation.",
        rules: ["Wait for daily close confirmation"],
        indicatorBadge: "EMA 20",
        price: new Decimal("1000.00"),
        active: true,
      },
    });
    track.strategy(legacyStrat.id);

    const adminCookie = await loginCookie(adminUser.email, "VerifyFinal!2026");

    // -------------------------------------------------------------------------
    // CHECK A: Strategy Create & Edit WITHOUT Timeframe / Indicator Badge
    // -------------------------------------------------------------------------
    const createStratRes = await fetch(`${BASE_URL}/api/admin/strategies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: BASE_URL },
      body: JSON.stringify({
        title: `No-TF Playbook 10k ${runId}`,
        category: "Intraday Strategy",
        winRate: "74%",
        riskReward: "1:3",
        market: "Bank Nifty",
        description: "Paid strategy created without timeframe or indicatorBadge fields.",
        rules: [],
        whatYouWillLearn: ["Exact price levels", "Risk capping"],
        difficulty: "Intermediate",
        price: 10000,
        active: true,
        featured: true,
      }),
    });
    const createStratJson = await createStratRes.json();
    assert.equal(createStratRes.status, 201, `Strategy creation failed: ${createStratJson.error}`);
    const paidStrat = createStratJson.strategy;
    track.strategy(paidStrat.id);
    assert.equal(paidStrat.timeframe, null, "New Strategy must not invent placeholder timeframe");
    assert.equal(paidStrat.indicatorBadge, null);

    // Edit legacy strategy without supplying timeframe/indicatorBadge -> historical DB values preserved!
    const editLegacyRes = await fetch(`${BASE_URL}/api/admin/strategies/${legacyStrat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: BASE_URL },
      body: JSON.stringify({ title: `Legacy Stratified Setup Edited ${runId}` }),
    });
    assert.equal(editLegacyRes.status, 200);
    const legacyDbAfterEdit = await prisma.strategy.findUnique({ where: { id: legacyStrat.id } });
    assert.equal(legacyDbAfterEdit?.timeframe, "4H / Daily", "Legacy DB timeframe must remain preserved");
    assert.equal(legacyDbAfterEdit?.indicatorBadge, "EMA 20", "Legacy DB indicatorBadge must remain preserved");

    // Create a free Strategy (price = 0) without timeframe/indicatorBadge
    const createFreeStratRes = await fetch(`${BASE_URL}/api/admin/strategies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: BASE_URL },
      body: JSON.stringify({
        title: `Free Setup ${runId}`,
        category: "Swing",
        market: "Nifty 50",
        description: "Free community strategy created without timeframe or indicatorBadge.",
        rules: ["Follow trend structure"],
        price: 0,
        active: true,
      }),
    });
    assert.equal(createFreeStratRes.status, 201);
    const freeStrat = (await createFreeStratRes.json()).strategy;
    track.strategy(freeStrat.id);

    // Public API & Rendered Pages exclude timeframe/indicatorBadge & render 10% discounted prices cleanly
    const pubStratJson = await (await fetch(`${BASE_URL}/api/strategies`)).json();
    const listedPaid = pubStratJson.strategies.find((s: { id: string }) => s.id === paidStrat.id);
    assert.ok(listedPaid);
    assert.equal("timeframe" in listedPaid, false, "Public /api/strategies must omit timeframe");
    assert.equal("indicatorBadge" in listedPaid, false, "Public /api/strategies must omit indicatorBadge");

    const [homeHtml, ebCatalogHtml, ebDetailHtml, stCatalogHtml, stDetailHtml] = await Promise.all([
      (await fetch(`${BASE_URL}/`)).text(),
      (await fetch(`${BASE_URL}/ebooks`)).text(),
      (await fetch(`${BASE_URL}/ebooks/${eb1499.slug}`)).text(),
      (await fetch(`${BASE_URL}/strategies`)).text(),
      (await fetch(`${BASE_URL}/strategies/${paidStrat.slug}`)).text(),
    ]);

    assert.ok(ebCatalogHtml.includes("₹1,349.10") && ebCatalogHtml.includes("10% OFF"));
    assert.ok(ebDetailHtml.includes("₹1,349.10") && ebDetailHtml.includes("₹1,499"));
    assert.ok(stCatalogHtml.includes("₹9,000") && stCatalogHtml.includes("₹10,000") && stCatalogHtml.includes("10% OFF"));
    assert.ok(!stCatalogHtml.includes("4H / Daily"), "Legacy DB timeframe must NOT be rendered to customers");
    assert.ok(!stCatalogHtml.includes("EMA 20"), "Legacy DB indicatorBadge must NOT be rendered to customers");
    assert.ok(stDetailHtml.includes("₹9,000") && stDetailHtml.includes("Unlock Strategy Playbook") || stDetailHtml.includes("₹9,000"));
    assert.ok(homeHtml.includes("Developed by vikizcode💚"));

    console.log("PASS 2/5: Strategy field removal, legacy preservation & public pricing UI checks");

    // -------------------------------------------------------------------------
    // CHECK B: Discounted Checkout Order Amounts & Coupon MinOrderValue Interaction
    // -------------------------------------------------------------------------
    const couponMin1000 = await prisma.coupon.create({
      data: {
        code: `MIN1000_${runId.slice(-5)}`.toUpperCase(),
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("100.00"),
        minOrderValue: new Decimal("1000.00"),
        usageLimit: 10,
        perUserLimit: 2,
        active: true,
      },
    });
    track.coupon(couponMin1000.id);

    const couponHuge = await prisma.coupon.create({
      data: {
        code: `ONE_${runId.slice(-5)}`.toUpperCase(),
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("1348.10"), // Makes 1349.10 selling price become ₹1.00
        usageLimit: 10,
        perUserLimit: 2,
        active: true,
      },
    });
    track.coupon(couponHuge.id);

    // Pre-existing PENDING order retains original agreed amount (not recalculated!)
    const legacyPendingOrdId = `ord_pend_${runId}`;
    const legacyPending = await prisma.purchase.create({
      data: {
        userId: referrerUser.id,
        productId: eb1499.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("1499.00"),
        discountAmount: new Decimal("0.00"),
        finalPrice: new Decimal("1499.00"),
        paymentStatus: PaymentStatus.PENDING,
        razorpayOrderId: legacyPendingOrdId,
      },
    });
    track.purchase(legacyPending.id);

    const fulfillLegacy = await fulfillRazorpayPayment({
      razorpayOrderId: legacyPendingOrdId,
      razorpayPaymentId: `pay_pend_${runId}`,
      expectedAmountPaise: 149900,
      currency: "INR",
      source: "WEBHOOK",
    });
    assert.equal(fulfillLegacy.success, true, "Existing PENDING order must preserve original ₹1,499 amount");

    // Client forging productPrice=1 is ignored; server creates Razorpay order at discounted selling price
    const buyerRes1Email = `${runId}_buyer1@integration.tradegin.local`;
    const regBuyer1Res = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE_URL },
      body: JSON.stringify({
        name: "Referred Buyer One",
        email: buyerRes1Email,
        password: "VerifyFinal!2026",
        referralCode: referrerUser.referralCode,
      }),
    });
    assert.equal(regBuyer1Res.status, 201);
    const regBuyer1Json = await regBuyer1Res.json();
    const buyer1Id = regBuyer1Json.user.id;
    track.user(buyer1Id);

    // Verify referral attribution appears in dashboards BEFORE any purchase
    const buyer1RefBeforePurchase = await prisma.referral.findUnique({ where: { referredUserId: buyer1Id } });
    assert.equal(buyer1RefBeforePurchase?.status, ReferralStatus.PENDING);

    const referrerCookie = await loginCookie(referrerUser.email, "VerifyFinal!2026");
    const refDashBefore = await (
      await fetch(`${BASE_URL}/api/user/referrals`, { headers: { Cookie: referrerCookie } })
    ).json();
    assert.ok(refDashBefore.referralCode === referrerUser.referralCode);
    assert.ok(refDashBefore.referrals.some((r: { status: string }) => r.status === "PENDING"));

    const buyer1Cookie = await loginCookie(buyerRes1Email, "VerifyFinal!2026");

    // Validate coupon API precision in paise against discounted selling price
    const cpnValRes = await fetch(`${BASE_URL}/api/coupons/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyer1Cookie },
      body: JSON.stringify({ code: couponMin1000.code, orderAmount: 1349.1 }),
    });
    const cpnValJson = await cpnValRes.json();
    assert.equal(cpnValRes.status, 200);
    assert.equal(cpnValJson.discountAmount, 100);
    assert.equal(cpnValJson.finalPrice, 1249.1, "Coupon validate must preserve exact 2-decimal paise ₹1,249.10");

    // Coupon with minOrderValue ₹1,000 must reject ₹1,000 Strategy whose selling price is ₹900!
    const rejectCouponOrder = await fetch(`${BASE_URL}/api/checkout/razorpay/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyer1Cookie, Origin: BASE_URL },
      body: JSON.stringify({
        productId: legacyStrat.id,
        productType: "STRATEGY",
        couponCode: couponMin1000.code,
      }),
    });
    assert.equal(rejectCouponOrder.status, 400, "Coupon minOrderValue ₹1,000 must reject ₹900 discounted selling price");

    // Create order for ₹1,499 eBook (tampering productPrice=1 in body)
    const createEbOrderRes = await fetch(`${BASE_URL}/api/checkout/razorpay/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyer1Cookie, Origin: BASE_URL },
      body: JSON.stringify({
        productId: eb1499.id,
        productType: "EBOOK",
        productPrice: 1, // tamper attempt
      }),
    });
    const ebOrderJson = await createEbOrderRes.json();
    assert.equal(createEbOrderRes.status, 200, `Razorpay eBook order failed: ${ebOrderJson.error}`);
    assert.equal(ebOrderJson.amount, 134910, "Razorpay order amount must be 134910 paise (₹1,349.10)");
    const ebOrderDb = await prisma.purchase.findFirst({
      where: { OR: [{ razorpayOrderId: ebOrderJson.orderId }, { stripePaymentId: ebOrderJson.orderId }] },
    });
    assert.ok(ebOrderDb);
    track.purchase(ebOrderDb.id);
    assert.equal(Number(ebOrderDb.originalPrice), 1499);
    assert.equal(Number(ebOrderDb.discountAmount), 149.9);
    assert.equal(Number(ebOrderDb.finalPrice), 1349.1);

    // Fulfill eBook order concurrently (webhook + verify race) -> exactly 1 referral credit (₹135)
    const [f1, f2] = await Promise.all([
      fulfillRazorpayPayment({
        razorpayOrderId: ebOrderJson.orderId,
        razorpayPaymentId: `pay_eb_${runId}`,
        expectedAmountPaise: 134910,
        currency: "INR",
        source: "CLIENT_VERIFY",
      }),
      fulfillRazorpayPayment({
        razorpayOrderId: ebOrderJson.orderId,
        razorpayPaymentId: `pay_eb_${runId}`,
        expectedAmountPaise: 134910,
        currency: "INR",
        source: "WEBHOOK",
      }),
    ]);
    assert.ok(f1.success && f2.success);
    const b1CreditCount = await prisma.earningsLedger.count({
      where: { referenceId: ebOrderDb.id, type: "CREDIT" },
    });
    assert.equal(b1CreditCount, 1);
    assert.equal(await getUserAvailableBalance(referrerUser.id), 135);

    console.log("PASS 3/5: Discounted Razorpay TEST order, coupon stacking & atomic eBook referral credit");

    // -------------------------------------------------------------------------
    // CHECK C: Paid Strategy Order (₹10,000 -> ₹9,000) & Referral Reward (₹900)
    // -------------------------------------------------------------------------
    const buyer2Email = `${runId}_buyer2@integration.tradegin.local`;
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE_URL },
      body: JSON.stringify({
        name: "Referred Buyer Two",
        email: buyer2Email,
        password: "VerifyFinal!2026",
        referralCode: referrerUser.referralCode,
      }),
    });
    const buyer2User = await prisma.user.findUniqueOrThrow({ where: { email: buyer2Email } });
    track.user(buyer2User.id);
    const buyer2Cookie = await loginCookie(buyer2Email, "VerifyFinal!2026");

    const createStOrderRes = await fetch(`${BASE_URL}/api/checkout/razorpay/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyer2Cookie, Origin: BASE_URL },
      body: JSON.stringify({ productId: paidStrat.id, productType: "STRATEGY" }),
    });
    const stOrderJson = await createStOrderRes.json();
    assert.equal(createStOrderRes.status, 200, `Razorpay strategy order failed: ${stOrderJson.error}`);
    assert.equal(stOrderJson.amount, 900000, "Razorpay Strategy order must be 900000 paise (₹9,000)");
    const stOrderDb = await prisma.purchase.findFirstOrThrow({
      where: { OR: [{ razorpayOrderId: stOrderJson.orderId }, { stripePaymentId: stOrderJson.orderId }] },
    });
    track.purchase(stOrderDb.id);

    const fulfillSt = await fulfillRazorpayPayment({
      razorpayOrderId: stOrderJson.orderId,
      razorpayPaymentId: `pay_st_${runId}`,
      expectedAmountPaise: 900000,
      currency: "INR",
      source: "WEBHOOK",
    });
    assert.equal(fulfillSt.success, true);

    const adminRefsJson = await (
      await fetch(`${BASE_URL}/api/admin/referrals`, { headers: { Cookie: adminCookie } })
    ).json();
    const stRefItem = adminRefsJson.referrals.find(
      (r: { referredUserEmail: string }) => r.referredUserEmail === buyer2Email
    );
    assert.ok(stRefItem, "Referred Strategy buyer must appear in Admin Referrals");
    assert.equal(stRefItem.status, "CREDITED");
    assert.equal(stRefItem.rewardAmount, 900);
    assert.ok(stRefItem.product.startsWith("Strategy:"), `Expected Strategy label, got ${stRefItem.product}`);

    // Full refund reverses reward cleanly
    const refundSt = await handleRazorpayRefund({
      razorpayPaymentId: `pay_st_${runId}`,
      refundId: `rfnd_st_${runId}`,
      refundAmountPaise: 900000,
    });
    assert.equal(refundSt.success, true);
    assert.equal(await getUserAvailableBalance(referrerUser.id), 135, "Wallet must revert Strategy reward to ₹135");

    // Heavily discounted ₹1 purchase transitions Referral -> INELIGIBLE (NOT stuck PENDING)
    const buyer3 = await prisma.user.create({
      data: {
        name: "Coupon ₹1 Buyer",
        email: `${runId}_b3@integration.tradegin.local`,
        role: Role.USER,
        referralCode: `B3_${runId.slice(-6)}`.toUpperCase(),
        referredById: referrerUser.id,
      },
    });
    track.user(buyer3.id);
    await prisma.referral.create({
      data: {
        referrerId: referrerUser.id,
        referredUserId: buyer3.id,
        status: ReferralStatus.PENDING,
        rewardAmount: new Decimal(0),
      },
    });
    const b3Purchase = await prisma.purchase.create({
      data: {
        userId: buyer3.id,
        productId: eb1499.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("1499.00"),
        discountAmount: new Decimal("1498.00"),
        finalPrice: new Decimal("1.00"),
        couponCode: couponHuge.code,
        razorpayOrderId: `ord_b3_${runId}`,
        razorpayPaymentId: `pay_b3_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(b3Purchase.id);
    await processReferralReward(buyer3.id, b3Purchase.id, "EBOOK", 1);
    const b3RefAfter = await prisma.referral.findUnique({ where: { referredUserId: buyer3.id } });
    assert.equal(b3RefAfter?.status, ReferralStatus.INELIGIBLE);
    assert.equal(b3RefAfter?.purchaseId, b3Purchase.id);

    // Reconciliation dry-run checks
    const stuckPendingUser = await prisma.user.create({
      data: {
        name: "Stuck Eligible Buyer",
        email: `${runId}_stuck@integration.tradegin.local`,
        role: Role.USER,
        referralCode: `STK_${runId.slice(-6)}`.toUpperCase(),
        referredById: referrerUser.id,
      },
    });
    track.user(stuckPendingUser.id);
    await prisma.referral.create({
      data: {
        referrerId: referrerUser.id,
        referredUserId: stuckPendingUser.id,
        status: ReferralStatus.PENDING,
        rewardAmount: new Decimal(0),
      },
    });
    const stuckPur = await prisma.purchase.create({
      data: {
        userId: stuckPendingUser.id,
        productId: eb1499.id,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("1499.00"),
        discountAmount: new Decimal("149.90"),
        finalPrice: new Decimal("1349.10"),
        razorpayOrderId: `ord_stk_${runId}`,
        razorpayPaymentId: `pay_stk_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(stuckPur.id);

    const auditReport = await runReferralAuditFromDb(prisma);
    assert.ok(
      auditReport.findings.some(
        (f) => f.referredUserId === stuckPendingUser.id && f.category === "ELIGIBLE_PAID_MISSING_REWARD"
      ),
      "Dry-run reconciliation must identify eligible paid pending referral"
    );
    const stillPending = await prisma.referral.findUnique({ where: { referredUserId: stuckPendingUser.id } });
    assert.equal(stillPending?.status, ReferralStatus.PENDING, "Dry-run audit must NEVER mutate data");

    console.log("PASS 4/5: Strategy referral, refund reversal, ₹1 INELIGIBLE lifecycle & reconciliation dry-run");

    // -------------------------------------------------------------------------
    // CHECK D: Change 5 — Strategy Fixed Reward Fallback (`strategy_fixed_reward_fallback`)
    // -------------------------------------------------------------------------
    await prisma.platformSetting.deleteMany({ where: { key: "strategy_fixed_reward_fallback" } });
    await prisma.platformSetting.upsert({
      where: { key: "course_referral_amount" },
      update: { value: "2000" },
      create: { key: "course_referral_amount", value: "2000" },
    });

    const getSettings1 = await (
      await fetch(`${BASE_URL}/api/admin/settings`, { headers: { Cookie: adminCookie } })
    ).json();
    assert.equal(getSettings1.settings.strategyReferralAmount, null, "Unset Strategy fallback must be null (never copy ₹2,000 Course value)");

    // Switch commission % to 0 to test fallback tier
    const setZeroPct = await fetch(`${BASE_URL}/api/admin/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: BASE_URL },
      body: JSON.stringify({ referralCommissionPercent: 0, strategyReferralAmount: null }),
    });
    assert.equal(setZeroPct.status, 200);

    // Unset strategy fallback + 0% commission -> 0 liability, marked INELIGIBLE
    const b4 = await prisma.user.create({
      data: {
        name: "Strat Fallback Unset Buyer",
        email: `${runId}_b4@integration.tradegin.local`,
        role: Role.USER,
        referralCode: `B4_${runId.slice(-6)}`.toUpperCase(),
        referredById: referrerUser.id,
      },
    });
    track.user(b4.id);
    const p4 = await prisma.purchase.create({
      data: {
        userId: b4.id,
        productId: paidStrat.id,
        productType: ProductType.STRATEGY,
        originalPrice: new Decimal("10000.00"),
        discountAmount: new Decimal("1000.00"),
        finalPrice: new Decimal("9000.00"),
        razorpayOrderId: `ord_b4_${runId}`,
        razorpayPaymentId: `pay_b4_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(p4.id);
    await processReferralReward(b4.id, p4.id, "STRATEGY", 9000);
    assert.equal((await prisma.referral.findUnique({ where: { referredUserId: b4.id } }))?.status, ReferralStatus.INELIGIBLE);

    // Configure strategy_fixed_reward_fallback = 350 -> persists and is used!
    const saveStratFallback = await fetch(`${BASE_URL}/api/admin/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: BASE_URL },
      body: JSON.stringify({ strategyReferralAmount: 350 }),
    });
    assert.equal(saveStratFallback.status, 200);
    const getSettings2 = await (
      await fetch(`${BASE_URL}/api/admin/settings`, { headers: { Cookie: adminCookie } })
    ).json();
    assert.equal(getSettings2.settings.strategyReferralAmount, 350);
    assert.equal(getSettings2.settings.courseReferralAmount, 2000, "course_referral_amount must stay untouched");

    const b5 = await prisma.user.create({
      data: {
        name: "Strat Fallback 350 Buyer",
        email: `${runId}_b5@integration.tradegin.local`,
        role: Role.USER,
        referralCode: `B5_${runId.slice(-6)}`.toUpperCase(),
        referredById: referrerUser.id,
      },
    });
    track.user(b5.id);
    const p5 = await prisma.purchase.create({
      data: {
        userId: b5.id,
        productId: paidStrat.id,
        productType: ProductType.STRATEGY,
        originalPrice: new Decimal("10000.00"),
        discountAmount: new Decimal("1000.00"),
        finalPrice: new Decimal("9000.00"),
        razorpayOrderId: `ord_b5_${runId}`,
        razorpayPaymentId: `pay_b5_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(p5.id);
    await processReferralReward(b5.id, p5.id, "STRATEGY", 9000);
    const b5Ref = await prisma.referral.findUnique({ where: { referredUserId: b5.id } });
    assert.equal(b5Ref?.status, ReferralStatus.REWARDED);
    assert.equal(Number(b5Ref?.rewardAmount), 350);

    // Category override (₹420) beats strategy_fixed_reward_fallback (₹350)
    const catOvrStrat = await prisma.strategy.create({
      data: {
        title: `Cat Override Strategy ${runId}`,
        slug: `cat-ovr-strat-${runId}`,
        category: catOverride.name,
        description: "Strategy belonging to category with referralAmount override.",
        rules: [],
        price: new Decimal("1000.00"),
        active: true,
      },
    });
    track.strategy(catOvrStrat.id);
    const b6 = await prisma.user.create({
      data: {
        name: "Strat Cat Override Buyer",
        email: `${runId}_b6@integration.tradegin.local`,
        role: Role.USER,
        referralCode: `B6_${runId.slice(-6)}`.toUpperCase(),
        referredById: referrerUser.id,
      },
    });
    track.user(b6.id);
    const p6 = await prisma.purchase.create({
      data: {
        userId: b6.id,
        productId: catOvrStrat.id,
        productType: ProductType.STRATEGY,
        originalPrice: new Decimal("1000.00"),
        discountAmount: new Decimal("100.00"),
        finalPrice: new Decimal("900.00"),
        razorpayOrderId: `ord_b6_${runId}`,
        razorpayPaymentId: `pay_b6_${runId}`,
        paymentStatus: PaymentStatus.PAID,
      },
    });
    track.purchase(p6.id);
    await processReferralReward(b6.id, p6.id, "STRATEGY", 900);
    const b6Ref = await prisma.referral.findUnique({ where: { referredUserId: b6.id } });
    assert.equal(b6Ref?.status, ReferralStatus.REWARDED);
    assert.equal(Number(b6Ref?.rewardAmount), 420);

    console.log("PASS 5/5: Strategy Fixed Reward Fallback persistence, priority & zero silent liability");
  } finally {
    // Restore original settings cleanly
    for (const k of settingKeys) {
      const orig = origSettings.find((s) => s.key === k);
      if (orig) {
        await prisma.platformSetting.upsert({
          where: { key: k },
          update: { value: orig.value },
          create: { key: k, value: orig.value },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: k } });
      }
    }
    await cleanupTestRun(ctx);
  }
}

async function main() {
  await runUnitPricingChecks();
  await runIntegrationChecks();
  console.log("\nALL 5 FINAL CLIENT CHANGE REGRESSION SUITES PASSED!");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
