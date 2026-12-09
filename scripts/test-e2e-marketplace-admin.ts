/**
 * TradeGin — Full HTTP E2E Marketplace, Admin CRUD, Payment Verify/Webhook, Referrals & Withdrawals Acceptance Suite
 *
 * Executes strictly against local `next start` (NODE_ENV=production) backed by
 * the disposable integration Neon branch (`ep-old-waterfall-azz1r93i` ONLY).
 * Zero mutations to staging or production, zero live payment calls.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { createRequire } from "module";

const requireFromRepo = createRequire(path.resolve(process.cwd(), "package.json"));
const { PrismaClient } = requireFromRepo("@prisma/client");

let passed = 0;
let failed = 0;

function assert(desc: string, cond: boolean, detail?: string) {
  if (cond) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${desc}${detail ? ` -> ${detail}` : ""}`);
    failed++;
  }
}

async function waitForServer(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not start in time");
}

function mergeCookies(existing: string[], setCookies: string[]) {
  let out = [...existing];
  for (const raw of setCookies) {
    const kv = raw.split(";")[0];
    const key = kv.split("=")[0];
    out = out.filter((c) => !c.startsWith(key + "="));
    out.push(kv);
  }
  return out;
}

async function loginSession(base: string, email: string, password: string) {
  const csrfRes = await fetch(`${base}/api/auth/csrf`);
  let cookies = mergeCookies([], csrfRes.headers.getSetCookie?.() || []);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

  const loginRes = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
      cookie: cookies.join("; "),
    },
    body: new URLSearchParams({
      email,
      password,
      csrfToken,
      callbackUrl: `${base}/dashboard`,
    }).toString(),
    redirect: "manual",
  });
  cookies = mergeCookies(cookies, loginRes.headers.getSetCookie?.() || []);
  return cookies.join("; ");
}

async function main() {
  console.log("=================================================================");
  console.log(" TradeGin — HTTP E2E Marketplace, Admin & Financial Acceptance");
  console.log("=================================================================\n");

  const root = process.cwd();
  const envPath = path.resolve(root, ".env.integration.local");
  const envVars: Record<string, string> = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) envVars[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  if (!envVars.DATABASE_URL?.includes("ep-old-waterfall-azz1r93i")) {
    throw new Error("ABORT: Expected disposable integration Neon host ep-old-waterfall-azz1r93i");
  }
  Object.assign(process.env, envVars);
  const prisma = new PrismaClient();

  const port = 3097;
  const base = `http://127.0.0.1:${port}`;
  const runTag = `e2e_${Date.now()}`;
  const testSecret = "test_rzp_secret_only_for_hmac_verification";
  const testWebhookSecret = "test_rzp_webhook_secret_only_for_hmac";

  const adminEmail = `${runTag}_admin@integration.tradegin.test`;
  const referrerEmail = `${runTag}_ref@integration.tradegin.test`;
  const buyerEmail = `${runTag}_buyer@integration.tradegin.test`;
  const outsiderEmail = `${runTag}_outsider@integration.tradegin.test`;
  const pass = "E2eStrongPass!123";

  let categoryId = "";
  let ebookId = "";
  let ebookSlug = "";
  let courseId = "";
  let courseSlug = "";
  let lessonId = "";
  const createdUserIds: string[] = [];
  const createdCouponCodes: string[] = [];

  const nextBin = path.resolve(root, "node_modules/next/dist/bin/next");
  const proc = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: envVars.DATABASE_URL,
      DIRECT_URL: envVars.DIRECT_URL,
      AUTH_SECRET: "integration-e2e-auth-secret-0123456789",
      NEXTAUTH_SECRET: "integration-e2e-auth-secret-0123456789",
      NEXTAUTH_URL: base,
      AUTH_URL: base,
      AUTH_TRUST_HOST: "true",
      RAZORPAY_KEY_ID: "rzp_test_isolated_mock_id",
      NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_isolated_mock_id",
      RAZORPAY_KEY_SECRET: testSecret,
      RAZORPAY_WEBHOOK_SECRET: testWebhookSecret,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await waitForServer(`${base}/login`);

    // 1. Register users cleanly through /api/auth/register + promote Admin in isolated DB
    const regAdmin = (await (
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "E2E Admin", email: adminEmail, password: pass }),
      })
    ).json()) as { user: { id: string } };
    createdUserIds.push(regAdmin.user.id);
    await prisma.user.update({ where: { id: regAdmin.user.id }, data: { role: "ADMIN" } });

    const regRef = (await (
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "E2E Referrer", email: referrerEmail, password: pass }),
      })
    ).json()) as { user: { id: string; referralCode: string } };
    createdUserIds.push(regRef.user.id);

    const regBuyer = (await (
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "E2E Buyer",
          email: buyerEmail,
          password: pass,
          referralCode: regRef.user.referralCode,
        }),
      })
    ).json()) as { user: { id: string } };
    createdUserIds.push(regBuyer.user.id);

    const regOut = (await (
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "E2E Outsider", email: outsiderEmail, password: pass }),
      })
    ).json()) as { user: { id: string } };
    createdUserIds.push(regOut.user.id);

    const adminCookie = await loginSession(base, adminEmail, pass);
    const refCookie = await loginSession(base, referrerEmail, pass);
    const buyerCookie = await loginSession(base, buyerEmail, pass);
    const outsiderCookie = await loginSession(base, outsiderEmail, pass);

    // 2. Phase 5: Admin CRUD & USER 403 enforcement
    for (const admRoute of [
      "/api/admin/categories",
      "/api/admin/ebooks",
      "/api/admin/courses",
      "/api/admin/coupons",
      "/api/admin/users",
      "/api/admin/orders",
      "/api/admin/referrals",
      "/api/admin/settings",
      "/api/admin/withdrawals",
    ]) {
      const denied = await fetch(`${base}${admRoute}`, { headers: { cookie: buyerCookie } });
      assert(`USER GET ${admRoute} rejected (403)`, denied.status === 403, `got ${denied.status}`);
    }

    const catRes = await fetch(`${base}/api/admin/categories`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        name: `Category ${runTag}`,
        description: "E2E test category",
        active: true,
        referralAmount: 100,
      }),
    });
    const catJson = (await catRes.json()) as { success?: boolean; category?: { id: string; name: string } };
    categoryId = catJson.category?.id || "";
    assert("ADMIN creates Category via POST /api/admin/categories", catRes.status === 200 && Boolean(categoryId));

    const ebRes = await fetch(`${base}/api/admin/ebooks`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `E2E Option Flow Guide ${runTag}`,
        shortDescription: "Detailed trading options eBook for E2E verification.",
        description: "Complete E2E verification trading eBook covering structure, risk, and execution.",
        price: 1000,
        category: catJson.category?.name,
        pages: 80,
        featured: true,
        chapters: [{ title: "Chapter 1: Setup Rules", content: "Protected chapter body secret-check-123", order: 1 }],
      }),
    });
    const ebJson = (await ebRes.json()) as { success?: boolean; ebook?: { id: string; slug: string } };
    ebookId = ebJson.ebook?.id || "";
    ebookSlug = ebJson.ebook?.slug || "";
    assert("ADMIN creates Ebook via POST /api/admin/ebooks", ebRes.status === 200 && Boolean(ebookId));

    const csRes = await fetch(`${base}/api/admin/courses`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `E2E Price Action Mastery ${runTag}`,
        shortDescription: "Comprehensive E2E video course for entitlement verification.",
        description: "Full E2E video course covering market structure and risk management.",
        price: 2000,
        category: catJson.category?.name,
        lessons: [
          {
            title: "Lesson 1: Tape Reading",
            videoUrl: "https://player.vimeo.com/video/123456789",
            duration: "12:00",
            isFree: false,
            content: "Protected transcript body",
          },
        ],
      }),
    });
    const csJson = (await csRes.json()) as { success?: boolean; course?: { id: string; slug: string } };
    courseId = csJson.course?.id || "";
    courseSlug = csJson.course?.slug || "";
    const dbLessons = await prisma.courseLesson.findMany({ where: { courseId } });
    lessonId = dbLessons[0]?.id || "";
    assert("ADMIN creates Course with lesson via POST /api/admin/courses", csRes.status === 200 && Boolean(courseId) && Boolean(lessonId));

    const freeCouponCode = `FREE${Date.now().toString().slice(-6)}`;
    createdCouponCodes.push(freeCouponCode);
    const cpRes = await fetch(`${base}/api/admin/coupons`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        code: freeCouponCode,
        discountType: "PERCENTAGE",
        discountValue: 100,
        minOrderValue: 0,
        usageLimit: 5,
        perUserLimit: 1,
      }),
    });
    assert("ADMIN creates Coupon via POST /api/admin/coupons", cpRes.status === 200);

    // 3. Phase 2: Public Marketplace & Protected Content Leak Prevention
    const pubEbRes = await fetch(`${base}/api/ebooks?slug=${ebookSlug}`);
    const pubEbText = await pubEbRes.text();
    const pubCsRes = await fetch(`${base}/api/courses?slug=${courseSlug}`);
    const pubCsText = await pubCsRes.text();
    assert(
      "Public /api/ebooks returns active eBook WITHOUT leaking protected chapter content",
      pubEbRes.status === 200 && pubEbText.includes(ebookId) && !pubEbText.includes("Protected chapter body")
    );
    assert(
      "Public /api/courses returns active course WITHOUT leaking lesson videoUrl/content",
      pubCsRes.status === 200 && pubCsText.includes(courseId) && !pubCsText.includes("123456789")
    );
    assert(
      "Public SSR /ebooks/[slug] and /courses/[slug] return 200",
      (await fetch(`${base}/ebooks/${ebookSlug}`)).status === 200 &&
        (await fetch(`${base}/courses/${courseSlug}`)).status === 200
    );

    // Unpublish toggle check
    await fetch(`${base}/api/admin/ebooks`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ id: ebookId, active: false }),
    });
    const pubHidden = await (await fetch(`${base}/api/ebooks?slug=${ebookSlug}`)).json();
    assert("Unpublished eBook (active=false) hidden from public /api/ebooks", pubHidden.ebooks?.length === 0);
    await fetch(`${base}/api/admin/ebooks`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ id: ebookId, active: true }),
    });

    // Unpurchased buyer denied protected reader/player
    const preEb = await fetch(`${base}/api/user/ebooks/${ebookId}`, { headers: { cookie: buyerCookie } });
    const preCs = await fetch(`${base}/api/user/courses/${courseId}`, { headers: { cookie: buyerCookie } });
    assert("Unpurchased buyer gets 403 on eBook & Course content APIs", preEb.status === 403 && preCs.status === 403);

    // 4. Phase 3: Checkout, Signature Verification, Webhooks & Entitlements
    // 4a. Paid eBook PENDING order -> invalid verify rejected -> valid verify grants access + credits referral
    const pendingOrderId = `order_e2e_paid_${Date.now()}`;
    const paidPaymentId = `pay_e2e_paid_${Date.now()}`;
    const purchase = await prisma.purchase.create({
      data: {
        userId: regBuyer.user.id,
        productId: ebookId,
        productType: "EBOOK",
        originalPrice: 1000,
        discountAmount: 0,
        finalPrice: 1000,
        paymentStatus: "PENDING",
        razorpayOrderId: pendingOrderId,
      },
    });

    const simReject = await fetch(`${base}/api/checkout/razorpay/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: buyerCookie },
      body: JSON.stringify({ razorpay_order_id: pendingOrderId, razorpay_payment_id: paidPaymentId, simulated: true }),
    });
    assert("Simulated payment verify rejected (403) in production mode", simReject.status === 403);

    const badSigVerify = await fetch(`${base}/api/checkout/razorpay/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: buyerCookie },
      body: JSON.stringify({
        razorpay_order_id: pendingOrderId,
        razorpay_payment_id: paidPaymentId,
        razorpay_signature: "0000000000000000000000000000000000000000000000000000000000000000",
      }),
    });
    assert("Invalid Razorpay verify HMAC signature rejected (400)", badSigVerify.status === 400);

    const validSig = crypto.createHmac("sha256", testSecret).update(`${pendingOrderId}|${paidPaymentId}`).digest("hex");
    const goodVerify = await fetch(`${base}/api/checkout/razorpay/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: buyerCookie },
      body: JSON.stringify({
        razorpay_order_id: pendingOrderId,
        razorpay_payment_id: paidPaymentId,
        razorpay_signature: validSig,
      }),
    });
    assert("Valid Razorpay verify HMAC fulfills purchase (200)", goodVerify.status === 200);

    // 4b. Signed webhook replay (idempotent) + signed payment.failed
    const whPayload = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: paidPaymentId, order_id: pendingOrderId, amount: 100000 } } },
    });
    const whSig = crypto.createHmac("sha256", testWebhookSecret).update(whPayload).digest("hex");
    const whReplay = await fetch(`${base}/api/webhooks/razorpay`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-razorpay-signature": whSig, "x-razorpay-event-id": `evt_${runTag}_cap` },
      body: whPayload,
    });
    const ledgerCountAfterReplay = await prisma.earningsLedger.count({ where: { userId: regRef.user.id } });
    assert(
      "Signed webhook replay is idempotent (200, strictly 1 referral ledger credit)",
      whReplay.status === 200 && ledgerCountAfterReplay === 1
    );

    const failedOrderId = `order_e2e_fail_${Date.now()}`;
    const failedPayId = `pay_e2e_fail_${Date.now()}`;
    await prisma.purchase.create({
      data: {
        userId: regOut.user.id,
        productId: courseId,
        productType: "COURSE",
        originalPrice: 2000,
        discountAmount: 0,
        finalPrice: 2000,
        paymentStatus: "PENDING",
        razorpayOrderId: failedOrderId,
      },
    });
    const failPayload = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: failedPayId, order_id: failedOrderId, error_description: "Card declined" } } },
    });
    const failSig = crypto.createHmac("sha256", testWebhookSecret).update(failPayload).digest("hex");
    await fetch(`${base}/api/webhooks/razorpay`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-razorpay-signature": failSig, "x-razorpay-event-id": `evt_${runTag}_fail` },
      body: failPayload,
    });
    const failedOutCourse = await fetch(`${base}/api/user/courses/${courseId}`, { headers: { cookie: outsiderCookie } });
    const failedPurchaseDb = await prisma.purchase.findUnique({ where: { razorpayOrderId: failedOrderId } });
    assert(
      "Failed payment marks purchase FAILED and denies content access (403)",
      failedPurchaseDb?.paymentStatus === "FAILED" && failedOutCourse.status === 403
    );

    // 4c. 100% Free Coupon checkout flow for Course via HTTP POST /api/checkout/razorpay/create-order
    const freeCourseCheckout = await fetch(`${base}/api/checkout/razorpay/create-order`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: buyerCookie },
      body: JSON.stringify({ productId: courseId, productType: "COURSE", couponCode: freeCouponCode }),
    });
    const freeCourseJson = (await freeCourseCheckout.json()) as { success?: boolean; freePurchase?: boolean };
    assert(
      "100% Coupon checkout grants Course entitlement cleanly (200, freePurchase=true)",
      freeCourseCheckout.status === 200 && freeCourseJson.freePurchase === true
    );

    // Verify Buyer entitlements & progress & isolation vs Outsider
    const postEb = await fetch(`${base}/api/user/ebooks/${ebookId}`, { headers: { cookie: buyerCookie } });
    const postEbJson = (await postEb.json()) as { ebook?: { pdfUrl: string | null; chapters?: { content: string }[] } };
    assert(
      "Purchased buyer accesses eBook Web Reader content with pdfUrl=null",
      postEb.status === 200 &&
        postEbJson.ebook?.pdfUrl === null &&
        postEbJson.ebook?.chapters?.[0]?.content.includes("Protected chapter body") === true
    );

    const postCs = await fetch(`${base}/api/user/courses/${courseId}`, { headers: { cookie: buyerCookie } });
    const progRes = await fetch(`${base}/api/user/courses/${courseId}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: buyerCookie },
      body: JSON.stringify({ lessonId, completed: true }),
    });
    assert(
      "Purchased buyer accesses Course & persists lesson progress",
      postCs.status === 200 && progRes.status === 200
    );

    const outEb = await fetch(`${base}/api/user/ebooks/${ebookId}`, { headers: { cookie: outsiderCookie } });
    const outOrders = (await (await fetch(`${base}/api/user/orders`, { headers: { cookie: outsiderCookie } })).json()) as {
      orders: Array<{ userId?: string; razorpayOrderId?: string | null; paymentStatus: string }>;
    };
    assert(
      "Outsider user still denied purchased eBook (403) and sees zero buyer orders",
      outEb.status === 403 &&
        Array.isArray(outOrders.orders) &&
        !outOrders.orders.some((o) => o.razorpayOrderId === pendingOrderId)
    );

    // 5. Phase 4: Referrals & Manual Withdrawals over HTTP
    const refDash = (await (await fetch(`${base}/api/user/referrals`, { headers: { cookie: refCookie } })).json()) as {
      stats?: { totalEarned: number; availableBalance: number; converted: number };
    };
    assert(
      "Referrer /api/user/referrals shows converted=1 & credited ₹100 balance",
      refDash.stats?.converted === 1 && refDash.stats?.totalEarned === 100 && refDash.stats?.availableBalance === 100
    );

    // Withdrawals disabled by default
    const wdGetDisabled = (await (
      await fetch(`${base}/api/withdrawals`, { headers: { cookie: refCookie } })
    ).json()) as { withdrawalsEnabled?: boolean; earnedTotal?: number };
    assert(
      "Withdrawal GET returns withdrawalsEnabled=false & earnedTotal when disabled",
      wdGetDisabled.withdrawalsEnabled === false && typeof wdGetDisabled.earnedTotal === "number"
    );

    const wdDisabled = await fetch(`${base}/api/withdrawals`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: refCookie },
      body: JSON.stringify({ amount: 500, upiId: "seller@okicici" }),
    });
    assert("Withdrawal POST blocked (403) when withdrawals_enabled is false/unset", wdDisabled.status === 403);

    const invalidSettings = await fetch(`${base}/api/admin/settings`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ minWithdrawalAmount: -100 }),
    });
    assert("Admin settings POST rejects negative minWithdrawalAmount (400)", invalidSettings.status === 400);

    // Temporarily enable withdrawals in isolated DB to verify manual Admin workflow end-to-end
    await prisma.platformSetting.upsert({
      where: { key: "withdrawals_enabled" },
      update: { value: "true" },
      create: { key: "withdrawals_enabled", value: "true" },
    });
    // Seed min credit to 600 for withdrawal test
    await prisma.earningsLedger.create({
      data: { userId: regRef.user.id, type: "CREDIT", amount: 500, description: "E2E Bonus Credit for Withdrawal Flow" },
    });

    const wdGetEnabled = (await (
      await fetch(`${base}/api/withdrawals`, { headers: { cookie: refCookie } })
    ).json()) as { withdrawalsEnabled?: boolean; earnedTotal?: number; balance?: number };
    assert(
      "Withdrawal GET reflects enabled state and non-negative earnedTotal/balance",
      wdGetEnabled.withdrawalsEnabled === true &&
        Number(wdGetEnabled.earnedTotal) >= 500 &&
        Number(wdGetEnabled.balance) >= 500
    );

    const wdOver = await fetch(`${base}/api/withdrawals`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: refCookie },
      body: JSON.stringify({ amount: 900, upiId: "seller@okicici" }),
    });
    assert("Over-balance withdrawal rejected (400)", wdOver.status === 400);

    const wdCreate = await fetch(`${base}/api/withdrawals`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: refCookie },
      body: JSON.stringify({ amount: 500, upiId: "seller@okicici" }),
    });
    const wdCreateJson = (await wdCreate.json()) as { withdrawal?: { id: string; status: string } };
    const wdId = wdCreateJson.withdrawal?.id || "";
    assert("Enabled withdrawal request succeeds (201 PENDING)", wdCreate.status === 201 && Boolean(wdId));

    const admWdList = (await (
      await fetch(`${base}/api/admin/withdrawals`, { headers: { cookie: adminCookie } })
    ).json()) as {
      activeAdminCount?: number;
      withdrawals?: Array<{ id: string; upiId: string; maskedUpiId?: string }>;
    };
    const matchedWd = admWdList.withdrawals?.find((w) => w.id === wdId);
    assert(
      "Admin withdrawal review provides maskedUpiId, activeAdminCount, alongside active settlement UPI",
      Boolean(matchedWd) &&
        typeof admWdList.activeAdminCount === "number" &&
        matchedWd!.maskedUpiId?.includes("***") === true &&
        !matchedWd!.maskedUpiId!.includes("seller@")
    );

    const wdApprove = await fetch(`${base}/api/admin/withdrawals`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ withdrawalId: wdId, action: "APPROVE" }),
    });
    const wdInitiated = await fetch(`${base}/api/admin/withdrawals`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        withdrawalId: wdId,
        action: "MARK_INITIATED",
        reason: "Initiated IMPS transfer in HDFC banking portal",
      }),
    });
    const wdPay = await fetch(`${base}/api/admin/withdrawals`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        withdrawalId: wdId,
        action: "MARK_PAID",
        reference: `UTR${Date.now()}`,
      }),
    });
    const wdPayJson = (await wdPay.json()) as { withdrawal?: { status: string; upiId?: string } };
    assert(
      "Admin full manual lifecycle APPROVE -> MARK_INITIATED -> MARK_PAID with valid UTR succeeds (COMPLETED)",
      wdApprove.status === 200 &&
        wdInitiated.status === 200 &&
        wdPay.status === 200 &&
        wdPayJson.withdrawal?.status === "COMPLETED"
    );

    const [custWdPage, admWdPage] = await Promise.all([
      fetch(`${base}/dashboard/withdrawals`, { headers: { cookie: refCookie } }),
      fetch(`${base}/admin/withdrawals`, { headers: { cookie: adminCookie } }),
    ]);
    assert(
      "Customer and Admin withdrawal pages render 200 cleanly when withdrawals enabled",
      custWdPage.status === 200 && admWdPage.status === 200
    );

    // Silence unused var warning cleanly
    void purchase;
  } finally {
    proc.kill();
    // Clean up strictly the run's isolated records in ep-old-waterfall-azz1r93i
    await prisma.platformSetting.deleteMany({ where: { key: "withdrawals_enabled" } });
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.lessonProgress.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.earningsLedger.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.withdrawal.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.couponUsage.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.referral.deleteMany({
        where: { OR: [{ referrerId: { in: createdUserIds } }, { referredUserId: { in: createdUserIds } }] },
      });
      await prisma.purchase.deleteMany({ where: { userId: { in: createdUserIds } } });
    }
    await prisma.webhookEvent.deleteMany({ where: { eventId: { startsWith: `evt_${runTag}` } } });
    if (createdCouponCodes.length > 0) {
      await prisma.coupon.deleteMany({ where: { code: { in: createdCouponCodes } } });
    }
    if (ebookId) {
      await prisma.ebookChapter.deleteMany({ where: { ebookId } });
      await prisma.ebook.deleteMany({ where: { id: ebookId } });
    }
    if (courseId) {
      await prisma.courseLesson.deleteMany({ where: { courseId } });
      await prisma.course.deleteMany({ where: { id: courseId } });
    }
    if (categoryId) {
      await prisma.category.deleteMany({ where: { id: categoryId } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  }

  console.log("\n=================================================================");
  console.log(` Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
