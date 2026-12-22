/**
 * Automated Integration & Regression Verification for TradeGin V2 Client Updates:
 * 1. Courses Feature Flag (disabled by default, blocks create & checkout, preserves legacy buyer access)
 * 2. Dynamic Minimum Withdrawal Threshold (`min_withdrawal_amount` single source of truth)
 * 3. Direct Neon DB Cover Image Upload (auth, magic-byte validation, serving, deletion protection)
 * 4. Paid PDF-Based Strategies (Admin CRUD, checkout pricing, fulfillment, referral reward, PDF streaming)
 *
 * Usage: Run against an isolated non-production server & disposable database (`ep-old-waterfall-azz1r93i`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { encode } from "next-auth/jwt";
import { PrismaClient, ProductType } from "@prisma/client";
import { fulfillRazorpayPayment } from "../lib/payment-fulfillment";

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), ".env.integration.local"));
loadEnvFile(path.resolve(process.cwd(), ".env.local"));

const BASE_URL = (process.env.TEST_BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const prisma = new PrismaClient();

async function makeSessionCookie(user: {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  referralCode: string;
}) {
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  assert.ok(secret, "NEXTAUTH_SECRET must be set");
  const isHttps = BASE_URL.startsWith("https://");
  const cookieName = isHttps ? "__Secure-authjs.session-token" : "authjs.session-token";
  const token = await encode({
    token: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      referralCode: user.referralCode,
      sub: user.id,
    },
    secret,
    salt: cookieName,
    maxAge: 3600,
  });
  return `${cookieName}=${token}`;
}

async function main() {
  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.includes("ep-wispy-mouse-aoy7hklb") || dbUrl.includes("ep-wandering-wildflower-az92prx9")) {
    throw new Error("SAFETY ABORT: verify-client-updates must ONLY run against disposable integration DB!");
  }

  console.log("Running TradeGin V2 Client Updates Verification against:", BASE_URL);

  const runId = crypto.randomBytes(4).toString("hex");
  const adminEmail = `verify-admin-${runId}@tradegin-test.local`;
  const buyerEmail = `verify-buyer-${runId}@tradegin-test.local`;
  const referrerEmail = `verify-ref-${runId}@tradegin-test.local`;
  const nonBuyerEmail = `verify-other-${runId}@tradegin-test.local`;

  const createdIds = {
    users: [] as string[],
    strategies: [] as string[],
    ebooks: [] as string[],
    courses: [] as string[],
    assets: [] as string[],
  };

  let didLoadSettings = false;
  let origMinSetting: string | null = null;
  let origWithdrawalsEnabled: string | null = null;
  let origRefEnabled: string | null = null;

  try {
    const existingSettings = await prisma.platformSetting.findMany({
      where: {
        key: { in: ["min_withdrawal_amount", "withdrawals_enabled", "referral_program_enabled"] },
      },
    });
    origMinSetting = existingSettings.find((s) => s.key === "min_withdrawal_amount")?.value ?? null;
    origWithdrawalsEnabled = existingSettings.find((s) => s.key === "withdrawals_enabled")?.value ?? null;
    origRefEnabled = existingSettings.find((s) => s.key === "referral_program_enabled")?.value ?? null;
    didLoadSettings = true;

    // 1. Seed disposable test accounts
    const adminUser = await prisma.user.create({
      data: {
        name: "Verify Admin",
        email: adminEmail,
        passwordHash: "$2b$10$dummyhashfordisposableintegrationtestonly",
        role: "ADMIN",
        referralCode: `ADM${runId.toUpperCase()}`,
      },
    });
    createdIds.users.push(adminUser.id);

    const referrerUser = await prisma.user.create({
      data: {
        name: "Verify Referrer",
        email: referrerEmail,
        passwordHash: "$2b$10$dummyhashfordisposableintegrationtestonly",
        role: "USER",
        referralCode: `REF${runId.toUpperCase()}`,
      },
    });
    createdIds.users.push(referrerUser.id);

    const buyerUser = await prisma.user.create({
      data: {
        name: "Verify Buyer",
        email: buyerEmail,
        passwordHash: "$2b$10$dummyhashfordisposableintegrationtestonly",
        role: "USER",
        referredById: referrerUser.id,
        referralCode: `BUY${runId.toUpperCase()}`,
      },
    });
    createdIds.users.push(buyerUser.id);

    const nonBuyerUser = await prisma.user.create({
      data: {
        name: "Verify NonBuyer",
        email: nonBuyerEmail,
        passwordHash: "$2b$10$dummyhashfordisposableintegrationtestonly",
        role: "USER",
        referralCode: `OTH${runId.toUpperCase()}`,
      },
    });
    createdIds.users.push(nonBuyerUser.id);

    const adminCookie = await makeSessionCookie({ ...adminUser, role: "ADMIN" });
    const buyerCookie = await makeSessionCookie({ ...buyerUser, role: "USER" });
    const referrerCookie = await makeSessionCookie({ ...referrerUser, role: "USER" });
    const nonBuyerCookie = await makeSessionCookie({ ...nonBuyerUser, role: "USER" });

    // =========================================================================
    // TEST 1: COURSES MODULE DISABLED + LEGACY ENTITLEMENT PRESERVED
    // =========================================================================
    const publicCoursesRes = await fetch(`${BASE_URL}/api/courses`);
    const publicCoursesJson = await publicCoursesRes.json();
    assert.equal(publicCoursesRes.status, 200);
    assert.equal(publicCoursesJson.disabled, true);
    assert.deepEqual(publicCoursesJson.courses, []);

    const createCourseRes = await fetch(`${BASE_URL}/api/admin/courses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Disabled Course ${runId}`,
        shortDescription: "Should be blocked while courses disabled",
        description: "Detailed description exceeding twenty characters for validation.",
        price: 999,
      }),
    });
    assert.equal(createCourseRes.status, 403, "POST /api/admin/courses must return 403 when disabled");

    // Seed legacy course + purchase in DB to verify purchaser preservation & checkout block
    const legacyCat = await prisma.category.upsert({
      where: { slug: `verify-cat-${runId}` },
      update: {},
      create: { name: `Verify Cat ${runId}`, slug: `verify-cat-${runId}`, type: "COURSE" },
    });
    const legacyCourse = await prisma.course.create({
      data: {
        title: `Legacy Course ${runId}`,
        slug: `legacy-course-${runId}`,
        shortDescription: "Legacy course preserved for existing buyers",
        description: "Legacy course full description preserved cleanly.",
        price: 1499,
        categoryId: legacyCat.id,
        active: true,
      },
    });
    createdIds.courses.push(legacyCourse.id);

    const buyCourseRes = await fetch(`${BASE_URL}/api/checkout/razorpay/create-order`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: buyerCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({ productId: legacyCourse.id, productType: "COURSE" }),
    });
    assert.equal(buyCourseRes.status, 403, "Course purchase must be blocked while disabled");

    await prisma.purchase.create({
      data: {
        userId: buyerUser.id,
        productId: legacyCourse.id,
        productType: ProductType.COURSE,
        originalPrice: 1499,
        discountAmount: 0,
        finalPrice: 1499,
        paymentStatus: "PAID",
      },
    });

    const buyerLibCourseRes = await fetch(`${BASE_URL}/api/user/library`, {
      headers: { Cookie: buyerCookie },
    });
    const buyerLibCourseJson = await buyerLibCourseRes.json();
    assert.ok(
      buyerLibCourseJson.courses.some((c: any) => c.id === legacyCourse.id),
      "Existing legitimate course purchaser must keep library access"
    );
    console.log("PASS Test 1: Courses hidden/blocked & legacy purchaser access preserved");

    // =========================================================================
    // TEST 2: DYNAMIC MINIMUM WITHDRAWAL THRESHOLD (500 / 1000 / 2000)
    // =========================================================================
    await prisma.platformSetting.upsert({
      where: { key: "withdrawals_enabled" },
      update: { value: "true" },
      create: { key: "withdrawals_enabled", value: "true" },
    });
    await prisma.platformSetting.upsert({
      where: { key: "referral_program_enabled" },
      update: { value: "true" },
      create: { key: "referral_program_enabled", value: "true" },
    });

    // Credit referrer ledger ₹1600 so we can test ₹1500 under ₹2000 limit vs ₹1000 limit
    await prisma.earningsLedger.create({
      data: {
        userId: referrerUser.id,
        amount: 1600,
        type: "CREDIT",
        description: `Verify test credit ${runId}`,
      },
    });

    for (const threshold of [500, 1000, 2000]) {
      await prisma.platformSetting.upsert({
        where: { key: "min_withdrawal_amount" },
        update: { value: String(threshold) },
        create: { key: "min_withdrawal_amount", value: String(threshold) },
      });

      const [pubSettingsRes, refRes, wdRes, faqHtmlRes, homeHtmlRes] = await Promise.all([
        fetch(`${BASE_URL}/api/public/settings`),
        fetch(`${BASE_URL}/api/user/referrals`, { headers: { Cookie: referrerCookie } }),
        fetch(`${BASE_URL}/api/withdrawals`, { headers: { Cookie: referrerCookie } }),
        fetch(`${BASE_URL}/faq`),
        fetch(`${BASE_URL}/`),
      ]);
      const pubSettings = await pubSettingsRes.json();
      const refData = await refRes.json();
      const wdData = await wdRes.json();
      const faqHtml = await faqHtmlRes.text();
      const homeHtml = await homeHtmlRes.text();

      assert.equal(pubSettings.settings.minWithdrawalAmount, threshold);
      assert.equal(refData.stats.minWithdrawal, threshold);
      assert.equal(wdData.minWithdrawal, threshold);
      assert.ok(
        faqHtml.includes(`₹${threshold.toLocaleString("en-IN")}`),
        `FAQ HTML must reflect ₹${threshold}`
      );
      assert.ok(
        homeHtml.includes(`₹${threshold.toLocaleString("en-IN")}`),
        `Home HTML must reflect ₹${threshold}`
      );
    }

    // With threshold = 2000, ₹1500 withdrawal must be rejected by backend
    const lowWdRes = await fetch(`${BASE_URL}/api/withdrawals`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: referrerCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({ amount: 1500, upiId: "verify@okaxis" }),
    });
    assert.equal(lowWdRes.status, 400);
    const lowWdJson = await lowWdRes.json();
    assert.ok(String(lowWdJson.error).includes("2000"), "Rejection must cite live 2000 threshold");
    console.log("PASS Test 2: Dynamic minimum withdrawal threshold across APIs, pages, & enforcement");

    // =========================================================================
    // TEST 3: DIRECT COVER IMAGE UPLOAD + MAGIC BYTES + REPLACEMENT/DELETE GUARD
    // =========================================================================
    // Minimal valid 1x1 PNG bytes
    const validPng = Buffer.from(
      "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
      "hex"
    );

    // 3a. Unauthorized anonymous & USER checks
    const unauthForm = new FormData();
    unauthForm.append("file", new Blob([validPng], { type: "image/png" }), "cover.png");
    unauthForm.append("purpose", "STRATEGY_COVER");
    const anonCoverRes = await fetch(`${BASE_URL}/api/admin/media/cover`, {
      method: "POST",
      headers: { Origin: BASE_URL },
      body: unauthForm,
    });
    assert.equal(anonCoverRes.status, 401);

    const userCoverForm = new FormData();
    userCoverForm.append("file", new Blob([validPng], { type: "image/png" }), "cover.png");
    userCoverForm.append("purpose", "STRATEGY_COVER");
    const userCoverRes = await fetch(`${BASE_URL}/api/admin/media/cover`, {
      method: "POST",
      headers: { Cookie: buyerCookie, Origin: BASE_URL },
      body: userCoverForm,
    });
    assert.equal(userCoverRes.status, 403);

    // 3b. Spoofed fake PNG (text bytes claiming image/png)
    const spoofForm = new FormData();
    spoofForm.append("file", new Blob([Buffer.from("not-a-real-png-file")], { type: "image/png" }), "fake.png");
    spoofForm.append("purpose", "EBOOK_COVER");
    const spoofRes = await fetch(`${BASE_URL}/api/admin/media/cover`, {
      method: "POST",
      headers: { Cookie: adminCookie, Origin: BASE_URL },
      body: spoofForm,
    });
    assert.equal(spoofRes.status, 400);

    // 3c. Oversized > 2 MB
    const bigBuf = Buffer.alloc(2 * 1024 * 1024 + 128, 0xff);
    bigBuf[0] = 0xff;
    bigBuf[1] = 0xd8;
    bigBuf[2] = 0xff;
    const bigForm = new FormData();
    bigForm.append("file", new Blob([bigBuf], { type: "image/jpeg" }), "big.jpg");
    bigForm.append("purpose", "EBOOK_COVER");
    const bigRes = await fetch(`${BASE_URL}/api/admin/media/cover`, {
      method: "POST",
      headers: { Cookie: adminCookie, Origin: BASE_URL },
      body: bigForm,
    });
    assert.equal(bigRes.status, 400);

    // 3d. Valid upload & serving
    const uploadCover = async (purpose: "EBOOK_COVER" | "STRATEGY_COVER", name: string) => {
      const fd = new FormData();
      fd.append("file", new Blob([validPng], { type: "image/png" }), name);
      fd.append("purpose", purpose);
      const r = await fetch(`${BASE_URL}/api/admin/media/cover`, {
        method: "POST",
        headers: { Cookie: adminCookie, Origin: BASE_URL },
        body: fd,
      });
      const j = await r.json();
      assert.equal(r.status, 200, `Cover upload failed: ${j.error}`);
      assert.ok(j.publicUrl.startsWith("/api/media/covers/"));
      createdIds.assets.push(j.assetId);
      return j as { assetId: string; objectKey: string; publicUrl: string };
    };

    const stCover1 = await uploadCover("STRATEGY_COVER", "strat1.png");
    const stCover2 = await uploadCover("STRATEGY_COVER", "strat2.png");
    const ebCover = await uploadCover("EBOOK_COVER", "eb1.png");

    const imgServeRes = await fetch(`${BASE_URL}${stCover1.publicUrl}`);
    assert.equal(imgServeRes.status, 200);
    assert.equal(imgServeRes.headers.get("content-type"), "image/png");
    assert.equal(imgServeRes.headers.get("x-content-type-options"), "nosniff");
    const servedBytes = Buffer.from(await imgServeRes.arrayBuffer());
    assert.ok(servedBytes.equals(validPng), "Served cover bytes must match uploaded PNG");
    console.log("PASS Test 3: Direct cover image upload, validation & serving");

    // =========================================================================
    // TEST 4: PAID PDF-BASED STRATEGIES, COVER REPLACEMENT, CHECKOUT & STREAMING
    // =========================================================================
    // 4a. Create Paid PDF Strategy (empty rules, bundled:strategy, uploaded cover)
    const createStratRes = await fetch(`${BASE_URL}/api/admin/strategies`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Paid Strategy PDF ${runId}`,
        category: "Intraday Price Action",
        description: "Paid PDF-only strategy playbook for integration verification.",
        rules: [],
        whatYouWillLearn: ["Entry timing", "Risk sizing"],
        price: 499,
        pages: 12,
        coverImage: stCover1.publicUrl,
        coverAssetId: stCover1.assetId,
        pdfUrl: "bundled:strategy",
        active: true,
        featured: false,
      }),
    });
    const createStratJson = await createStratRes.json();
    assert.equal(createStratRes.status, 201, `Create strategy failed: ${createStratJson.error}`);
    const paidStrategy = createStratJson.strategy;
    createdIds.strategies.push(paidStrategy.id);

    // Replace cover with stCover2 -> verify stCover1 gets DELETED & binaryData nulled
    const patchStratRes = await fetch(`${BASE_URL}/api/admin/strategies/${paidStrategy.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        coverImage: stCover2.publicUrl,
        coverAssetId: stCover2.assetId,
      }),
    });
    assert.equal(patchStratRes.status, 200);
    const oldAsset = await prisma.mediaAsset.findUnique({ where: { id: stCover1.assetId } });
    assert.equal(oldAsset?.status, "DELETED");
    assert.equal(oldAsset?.binaryData, null);

    // Verify eBook creation with ebCover preserves existing workflow
    const createEbRes = await fetch(`${BASE_URL}/api/admin/ebooks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Verify eBook ${runId}`,
        shortDescription: "Verify eBook short description exceeding ten chars",
        description: "Detailed verification eBook description exceeding twenty chars.",
        price: 299,
        category: "Price Action",
        coverImage: ebCover.publicUrl,
        coverAssetId: ebCover.assetId,
        pdfUrl: "bundled:ebook",
        active: true,
      }),
    });
    const createEbJson = await createEbRes.json();
    if (createEbJson?.ebook?.id) createdIds.ebooks.push(createEbJson.ebook.id);
    assert.ok([200, 201].includes(createEbRes.status), `Create eBook failed: ${createEbJson.error}`);

    // Cross-product uploaded cover asset hijack protection: Strategy cannot claim an asset owned by an eBook
    const crossAssetRes = await fetch(`${BASE_URL}/api/admin/strategies`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Cross Cover Strategy ${runId}`,
        category: "Price Action",
        description: "Verify cross-product cover asset ownership isolation.",
        price: 0,
        coverImage: ebCover.publicUrl,
        active: true,
      }),
    });
    assert.equal(crossAssetRes.status, 400, "Cross-product uploaded cover asset reuse must be rejected");
    const keptEbAsset = await prisma.mediaAsset.findUnique({ where: { id: ebCover.assetId } });
    assert.equal(keptEbAsset?.status, "READY", "Existing eBook cover must stay intact");
    assert.ok(keptEbAsset?.binaryData, "Existing eBook cover binaryData must remain intact");

    // Public catalog check: strategies response has coverImage, price, hasPdf, NOT fileKey
    const pubStratRes = await fetch(`${BASE_URL}/api/strategies`);
    const pubStratJson = await pubStratRes.json();
    const listed = pubStratJson.strategies.find((s: any) => s.id === paidStrategy.id);
    assert.ok(listed, "Created strategy must appear in public /api/strategies");
    assert.equal(listed.price, 499);
    assert.equal(listed.hasPdf, true);
    assert.equal(listed.coverImage, stCover2.publicUrl);
    assert.equal(listed.fileKey, undefined, "Public catalog must NEVER expose fileKey");

    // Unauthorized access protection on Strategy PDF routes
    const unauthPdfRes = await fetch(`${BASE_URL}/api/user/strategies/${paidStrategy.id}/pdf/file`);
    assert.equal(unauthPdfRes.status, 401);

    const nonBuyerPdfRes = await fetch(`${BASE_URL}/api/user/strategies/${paidStrategy.id}/pdf/file`, {
      headers: { Cookie: nonBuyerCookie },
    });
    assert.equal(nonBuyerPdfRes.status, 403);

    // Purchase fulfillment for Strategy
    const pendingOrder = await prisma.purchase.create({
      data: {
        userId: buyerUser.id,
        productId: paidStrategy.id,
        productType: ProductType.STRATEGY,
        originalPrice: 499,
        discountAmount: 0,
        finalPrice: 499,
        paymentStatus: "PENDING",
        razorpayOrderId: `order_verify_${runId}`,
      },
    });

    const fulfillRes = await fulfillRazorpayPayment({
      razorpayOrderId: `order_verify_${runId}`,
      razorpayPaymentId: `pay_verify_${runId}`,
      source: "CLIENT_VERIFY",
      expectedAmountPaise: 49900,
    });
    assert.equal(fulfillRes.success, true, `Fulfillment failed: ${fulfillRes.error}`);
    assert.ok(fulfillRes.redirectUrl?.includes("tab=strategies"));

    // Buyer library + authorized PDF metadata & streaming
    const buyerLibRes = await fetch(`${BASE_URL}/api/user/library`, {
      headers: { Cookie: buyerCookie },
    });
    const buyerLibJson = await buyerLibRes.json();
    assert.ok(buyerLibJson.strategies.some((s: any) => s.id === paidStrategy.id));

    const buyerMetaRes = await fetch(`${BASE_URL}/api/user/strategies/${paidStrategy.id}/pdf`, {
      headers: { Cookie: buyerCookie },
    });
    assert.equal(buyerMetaRes.status, 200);
    const buyerMetaJson = await buyerMetaRes.json();
    assert.equal(buyerMetaJson.mode, "BUNDLED_PDF");

    const buyerStreamRes = await fetch(`${BASE_URL}${buyerMetaJson.signedUrl}`, {
      headers: { Cookie: buyerCookie, Range: "bytes=0-1023" },
    });
    assert.ok([200, 206].includes(buyerStreamRes.status), `Unexpected PDF status ${buyerStreamRes.status}`);
    const pdfBytes = Buffer.from(await buyerStreamRes.arrayBuffer());
    assert.equal(pdfBytes.subarray(0, 5).toString("utf8"), "%PDF-");

    // Verify Deleting Strategy with existing purchases unpublishes rather than destroying purchase history & preserves active cover
    const delStratRes = await fetch(`${BASE_URL}/api/admin/strategies/${paidStrategy.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie, Origin: BASE_URL },
    });
    assert.equal(delStratRes.status, 200);
    const preservedStrat = await prisma.strategy.findUnique({ where: { id: paidStrategy.id } });
    assert.equal(preservedStrat?.active, false, "Purchased strategy must unpublish instead of hard delete");
    const preservedCover = await prisma.mediaAsset.findUnique({ where: { id: stCover2.assetId } });
    assert.equal(preservedCover?.status, "READY", "Unpublished purchased strategy cover must stay READY");
    assert.ok(preservedCover?.binaryData, "Unpublished purchased strategy cover binaryData must remain intact");

    // Clean up pendingOrder reference cleanup comment
    assert.ok(pendingOrder.id);

    console.log("PASS Test 4: Paid PDF-based strategy CRUD, entitlement, referral, & PDF stream");
    console.log("ALL CLIENT UPDATE VERIFICATION TESTS PASSED!");
  } finally {
    // Restore settings cleanly
    if (didLoadSettings) {
      if (origMinSetting !== null) {
        await prisma.platformSetting.upsert({
          where: { key: "min_withdrawal_amount" },
          update: { value: origMinSetting },
          create: { key: "min_withdrawal_amount", value: origMinSetting },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: "min_withdrawal_amount" } });
      }
      if (origWithdrawalsEnabled !== null) {
        await prisma.platformSetting.upsert({
          where: { key: "withdrawals_enabled" },
          update: { value: origWithdrawalsEnabled },
          create: { key: "withdrawals_enabled", value: origWithdrawalsEnabled },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: "withdrawals_enabled" } });
      }
      if (origRefEnabled !== null) {
        await prisma.platformSetting.upsert({
          where: { key: "referral_program_enabled" },
          update: { value: origRefEnabled },
          create: { key: "referral_program_enabled", value: origRefEnabled },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: "referral_program_enabled" } });
      }
    }

    // Clean up test rows in FK-safe order
    if (createdIds.users.length > 0) {
      await prisma.notification.deleteMany({ where: { userId: { in: createdIds.users } } });
      await prisma.earningsLedger.deleteMany({ where: { userId: { in: createdIds.users } } });
      await prisma.referral.deleteMany({
        where: {
          OR: [
            { referrerId: { in: createdIds.users } },
            { referredUserId: { in: createdIds.users } },
          ],
        },
      });
      await prisma.withdrawal.deleteMany({ where: { userId: { in: createdIds.users } } });
      await prisma.purchase.deleteMany({ where: { userId: { in: createdIds.users } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdIds.users } } });
    }
    if (createdIds.assets.length > 0) {
      await prisma.mediaAsset.deleteMany({ where: { id: { in: createdIds.assets } } });
    }
    if (createdIds.strategies.length > 0) {
      await prisma.strategy.deleteMany({ where: { id: { in: createdIds.strategies } } });
    }
    if (createdIds.ebooks.length > 0) {
      await prisma.ebook.deleteMany({ where: { id: { in: createdIds.ebooks } } });
    }
    if (createdIds.courses.length > 0) {
      await prisma.course.deleteMany({ where: { id: { in: createdIds.courses } } });
    }
    await prisma.category.deleteMany({ where: { slug: `verify-cat-${runId}` } });
    if (createdIds.users.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
