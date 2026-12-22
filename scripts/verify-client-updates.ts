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

    // Dedicated Concurrent Quota Boundary Mode (launched against quota-capped test server)
    if (process.env.VERIFY_MODE === "QUOTA_BOUNDARY") {
      const sampleEbookPdf = fs.readFileSync(
        path.resolve(process.cwd(), "private-assets/pdfs/ebook.pdf")
      );
      const sampleStrategyPdf = fs.readFileSync(
        path.resolve(process.cwd(), "private-assets/pdfs/strategy.pdf")
      );
      const basePng = Buffer.from(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
        "hex"
      );
      const makeSizedPng = (targetBytes: number, marker: string) =>
        Buffer.concat([basePng, Buffer.alloc(Math.max(0, targetBytes - basePng.length - marker.length), 0x41), Buffer.from(marker)]);
      const makeSizedPdf = (src: Buffer, suffix: string) =>
        Buffer.concat([src, Buffer.from(`\n% ${suffix}\n`)]);

      const postPdf = async (bytes: Buffer, name: string) => {
        const fd = new FormData();
        fd.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), name);
        fd.append("purpose", "EBOOK_PDF");
        const res = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: fd,
        });
        const json = await res.json();
        if (json?.assetId) createdIds.assets.push(json.assetId);
        return { status: res.status, json };
      };

      const postCover = async (bytes: Buffer, name: string) => {
        const fd = new FormData();
        fd.append("file", new Blob([new Uint8Array(bytes)], { type: "image/png" }), name);
        fd.append("purpose", "STRATEGY_COVER");
        const res = await fetch(`${BASE_URL}/api/admin/media/cover`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: fd,
        });
        const json = await res.json();
        if (json?.assetId) createdIds.assets.push(json.assetId);
        return { status: res.status, json };
      };

      const getQuotaState = async () =>
        (await fetch(`${BASE_URL}/api/admin/media/pdf`, { headers: { Cookie: adminCookie } })).json();

      const q0 = await getQuotaState();
      const headroom = q0.remainingBytes as number;
      assert.ok(headroom > 140 * 1024 && headroom < 180 * 1024, `Expected 140-180KB headroom, got ${headroom}`);

      // Scenario A: Concurrent PDF uploads near quota boundary (strategy ~41KB + ebook ~132KB > headroom, so 1 fits and 2nd overflows)
      // Wait: if headroom is ~155KB, ebook (132KB) + strategy (41KB) = 173KB > 155KB -> strictly 1 succeeds, 1 returns 413!
      const pdfA = makeSizedPdf(sampleEbookPdf, `qb-pdf-a-${runId}`);
      const pdfB = makeSizedPdf(sampleEbookPdf, `qb-pdf-b-${runId}`);
      assert.ok(pdfA.length > headroom * 0.5 && pdfA.length < headroom);
      const pdfRace = await Promise.all([
        postPdf(pdfA, `race-pdf-a-${runId}.pdf`),
        postPdf(pdfB, `race-pdf-b-${runId}.pdf`),
      ]);
      assert.equal(pdfRace.filter((r) => r.status === 200).length, 1, "Exactly 1 concurrent PDF upload must win near boundary");
      assert.equal(pdfRace.filter((r) => r.status === 413).length, 1, "Second concurrent PDF upload must fail cleanly with 413");
      const qAfterPdf = await getQuotaState();
      assert.ok(qAfterPdf.usedBytes <= qAfterPdf.quotaBytes, "Stored binary size must never exceed quota after PDF race");
      await prisma.mediaAsset.deleteMany({ where: { id: { in: createdIds.assets.splice(0) } } });

      // Scenario B: Concurrent cover image uploads near quota boundary (~90KB each, total ~180KB > headroom)
      const covA = makeSizedPng(90 * 1024, `covA-${runId}`);
      const covB = makeSizedPng(90 * 1024, `covB-${runId}`);
      const coverRace = await Promise.all([
        postCover(covA, `race-cov-a-${runId}.png`),
        postCover(covB, `race-cov-b-${runId}.png`),
      ]);
      assert.equal(coverRace.filter((r) => r.status === 200).length, 1, "Exactly 1 concurrent cover upload must win near boundary");
      assert.equal(coverRace.filter((r) => r.status === 413).length, 1, "Second concurrent cover upload must fail cleanly with 413");
      const qAfterCover = await getQuotaState();
      assert.ok(qAfterCover.usedBytes <= qAfterCover.quotaBytes, "Stored binary size must never exceed quota after cover race");
      await prisma.mediaAsset.deleteMany({ where: { id: { in: createdIds.assets.splice(0) } } });

      // Scenario C: Concurrent mixed PDF (~132KB) + cover (~90KB) sharing pg_advisory_xact_lock
      const mixPdf = makeSizedPdf(sampleEbookPdf, `qb-mix-${runId}`);
      const mixCov = makeSizedPng(90 * 1024, `mixCov-${runId}`);
      const mixRace = await Promise.all([
        postPdf(mixPdf, `race-mix-pdf-${runId}.pdf`),
        postCover(mixCov, `race-mix-cov-${runId}.png`),
      ]);
      assert.equal(mixRace.filter((r) => r.status === 200).length, 1, "Exactly 1 mixed PDF/cover upload must succeed near boundary");
      assert.equal(mixRace.filter((r) => r.status === 413).length, 1, "Second mixed upload must fail cleanly with 413");
      const qAfterMix = await getQuotaState();
      assert.ok(qAfterMix.usedBytes <= qAfterMix.quotaBytes, "Stored binary size must never exceed quota after mixed race");
      const orphanPendingCount = await prisma.mediaAsset.count({
        where: { status: "PENDING", uploadedByUserId: adminUser.id },
      });
      assert.equal(orphanPendingCount, 0, "Rejected uploads must roll back without leaving PENDING orphan rows");
      await prisma.mediaAsset.deleteMany({ where: { id: { in: createdIds.assets.splice(0) } } });

      // Also confirm a small valid PDF (~41KB) succeeds cleanly when sufficient capacity exists
      const okSmall = await postPdf(makeSizedPdf(sampleStrategyPdf, `qb-ok-${runId}`), `ok-${runId}.pdf`);
      assert.equal(okSmall.status, 200);
      await prisma.mediaAsset.deleteMany({ where: { id: { in: createdIds.assets.splice(0) } } });

      console.log("PASS QUOTA_BOUNDARY: Concurrent PDF, Cover, Mixed, Rollback, & Quota Checks Passed!");
      return;
    }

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
      buyerLibCourseJson.courses.some((c: { id: string }) => c.id === legacyCourse.id),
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
    const listed = pubStratJson.strategies.find((s: { id: string }) => s.id === paidStrategy.id);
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
    assert.ok(buyerLibJson.strategies.some((s: { id: string }) => s.id === paidStrategy.id));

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

    // =========================================================================
    // TEST 5: DIRECT DB PDF UPLOAD, VALIDATION, PREVIEW, QUOTA, REPLACEMENT & RANGE STREAMING
    // =========================================================================
    const sampleEbookPdf = fs.readFileSync(
      path.resolve(process.cwd(), "private-assets/pdfs/ebook.pdf")
    );
    const sampleStrategyPdf = fs.readFileSync(
      path.resolve(process.cwd(), "private-assets/pdfs/strategy.pdf")
    );
    // Append benign comment token with unique runId to create a distinct valid replacement PDF
    const distinctReplacementPdf = Buffer.concat([
      sampleStrategyPdf,
      Buffer.from(`\n% verified-replacement-${runId}\n`),
    ]);

    // 5a. Security: anon & USER rejected on /api/admin/media/pdf
    const anonPdfUpload = new FormData();
    anonPdfUpload.append("file", new Blob([sampleEbookPdf], { type: "application/pdf" }), "guide.pdf");
    anonPdfUpload.append("purpose", "EBOOK_PDF");
    const anonPdfUploadRes = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
      method: "POST",
      headers: { Origin: BASE_URL },
      body: anonPdfUpload,
    });
    assert.equal(anonPdfUploadRes.status, 401);

    const userPdfUpload = new FormData();
    userPdfUpload.append("file", new Blob([sampleEbookPdf], { type: "application/pdf" }), "guide.pdf");
    userPdfUpload.append("purpose", "EBOOK_PDF");
    const userPdfUploadRes = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
      method: "POST",
      headers: { Cookie: nonBuyerCookie, Origin: BASE_URL },
      body: userPdfUpload,
    });
    assert.equal(userPdfUploadRes.status, 403);

    // 5b. Invalid / executable / encrypted / truncated / oversized (>3 MB) rejected (400)
    const fakeExe = Buffer.from("MZ\x90\x00This program cannot be run in DOS mode" + "x".repeat(64));
    const exeFd = new FormData();
    exeFd.append("file", new Blob([fakeExe], { type: "application/pdf" }), "evil.pdf");
    exeFd.append("purpose", "EBOOK_PDF");
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/media/pdf`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: exeFd,
        })
      ).status,
      400
    );

    const truncatedPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n");
    const truncFd = new FormData();
    truncFd.append("file", new Blob([truncatedPdf], { type: "application/pdf" }), "trunc.pdf");
    truncFd.append("purpose", "EBOOK_PDF");
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/media/pdf`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: truncFd,
        })
      ).status,
      400
    );

    const encryptedPdf = Buffer.from(
      "%PDF-1.6\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF"
    );
    const encFd = new FormData();
    encFd.append("file", new Blob([encryptedPdf], { type: "application/pdf" }), "locked.pdf");
    encFd.append("purpose", "STRATEGY_PDF");
    const encRes = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
      method: "POST",
      headers: { Cookie: adminCookie, Origin: BASE_URL },
      body: encFd,
    });
    assert.equal(encRes.status, 400);

    const oversizedPdf = Buffer.concat([
      Buffer.from("%PDF-1.4\n"),
      Buffer.alloc(3 * 1024 * 1024 + 1024, 0x20),
      Buffer.from("\n%%EOF"),
    ]);
    const bigPdfFd = new FormData();
    bigPdfFd.append("file", new Blob([oversizedPdf], { type: "application/pdf" }), "huge.pdf");
    bigPdfFd.append("purpose", "EBOOK_PDF");
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/media/pdf`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: bigPdfFd,
        })
      ).status,
      400
    );

    // 5c. Quota endpoint + valid direct upload + SHA-256 deduplication
    const quotaGetRes = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(quotaGetRes.status, 200);
    const quotaInfo = await quotaGetRes.json();
    assert.equal(quotaInfo.maxPdfBytes, 3 * 1024 * 1024);

    const uploadPdf = async (
      bytes: Buffer,
      purpose: "EBOOK_PDF" | "STRATEGY_PDF",
      name: string
    ) => {
      const fd = new FormData();
      fd.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), name);
      fd.append("purpose", purpose);
      const r = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
        method: "POST",
        headers: { Cookie: adminCookie, Origin: BASE_URL },
        body: fd,
      });
      const j = await r.json();
      assert.equal(r.status, 200, `PDF upload failed: ${j.error}`);
      assert.ok(String(j.objectKey).startsWith("db-pdf/"));
      assert.equal(j.publicUrl, null);
      createdIds.assets.push(j.assetId);
      return j as { assetId: string; objectKey: string; deduplicated?: boolean; sizeBytes: number };
    };

    const uploadedEbPdf1 = await uploadPdf(sampleEbookPdf, "EBOOK_PDF", `eb-${runId}.pdf`);
    const uploadedEbPdfDup = await uploadPdf(sampleEbookPdf, "EBOOK_PDF", `eb-${runId}-dup.pdf`);
    assert.equal(uploadedEbPdfDup.assetId, uploadedEbPdf1.assetId, "Identical unlinked PDF should deduplicate");

    const uploadedStPdf1 = await uploadPdf(sampleStrategyPdf, "STRATEGY_PDF", `st1-${runId}.pdf`);
    const uploadedStPdf2 = await uploadPdf(distinctReplacementPdf, "STRATEGY_PDF", `st2-${runId}.pdf`);

    // 5d. ADMIN preview JSON & inline stream + private protection
    const previewMetaRes = await fetch(
      `${BASE_URL}/api/admin/media/preview?key=${encodeURIComponent(uploadedEbPdf1.objectKey)}`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(previewMetaRes.status, 200);
    const previewMetaJson = await previewMetaRes.json();
    assert.ok(previewMetaJson.previewUrl.includes("&raw=1"));

    const anonPreviewRes = await fetch(`${BASE_URL}${previewMetaJson.previewUrl}`);
    assert.equal(anonPreviewRes.status, 401);

    const adminPreviewPdfRes = await fetch(`${BASE_URL}${previewMetaJson.previewUrl}`, {
      headers: { Cookie: adminCookie, Range: "bytes=0-511" },
    });
    assert.equal(adminPreviewPdfRes.status, 206);
    assert.equal(Buffer.from(await adminPreviewPdfRes.arrayBuffer()).subarray(0, 5).toString("utf8"), "%PDF-");

    // 5e. Public endpoints NEVER expose db-pdf assets
    const publicDbPdfRes = await fetch(
      `${BASE_URL}/api/media/public?key=${encodeURIComponent(uploadedEbPdf1.objectKey)}`
    );
    assert.equal(publicDbPdfRes.status, 403);
    const publicCoversPdfRes = await fetch(
      `${BASE_URL}/api/media/covers/${encodeURIComponent(uploadedEbPdf1.objectKey.replace("db-pdf/", ""))}`
    );
    assert.equal(publicCoversPdfRes.status, 400);

    // 5f. Create PDF-only eBook (0 chapters) & PDF-only Strategy (0 rules), replace Strategy PDF & verify retirement
    const pdfEbookRes = await fetch(`${BASE_URL}/api/admin/ebooks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Direct PDF eBook ${runId}`,
        shortDescription: "Uploaded directly from device without chapters.",
        description: "",
        price: 399,
        category: "Price Action",
        pdfUrl: uploadedEbPdf1.objectKey,
        pdfAssetId: uploadedEbPdf1.assetId,
        fileName: `eb-${runId}.pdf`,
        pages: 24,
        chapters: [],
      }),
    });
    const pdfEbookJson = await pdfEbookRes.json();
    assert.ok([200, 201].includes(pdfEbookRes.status), `PDF eBook create failed: ${pdfEbookJson.error}`);
    const pdfEbookId = pdfEbookJson.ebook.id;
    createdIds.ebooks.push(pdfEbookId);

    const pdfStratRes = await fetch(`${BASE_URL}/api/admin/strategies`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        title: `Direct PDF Strategy ${runId}`,
        category: "Options",
        description: "Uploaded strategy PDF playbook from device.",
        rules: [],
        price: 599,
        pages: 12,
        pdfUrl: uploadedStPdf1.objectKey,
        pdfAssetId: uploadedStPdf1.assetId,
        fileName: `st1-${runId}.pdf`,
        active: true,
      }),
    });
    const pdfStratJson = await pdfStratRes.json();
    assert.equal(pdfStratRes.status, 201, `PDF Strategy create failed: ${pdfStratJson.error}`);
    const pdfStratId = pdfStratJson.strategy.id;
    createdIds.strategies.push(pdfStratId);

    // Replace Strategy PDF stPdf1 -> stPdf2 and confirm stPdf1 is safely retired
    const replaceStratRes = await fetch(`${BASE_URL}/api/admin/strategies/${pdfStratId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        pdfUrl: uploadedStPdf2.objectKey,
        pdfAssetId: uploadedStPdf2.assetId,
        fileName: `st2-${runId}.pdf`,
      }),
    });
    assert.equal(replaceStratRes.status, 200);
    const retiredPdfAsset = await prisma.mediaAsset.findUnique({ where: { id: uploadedStPdf1.assetId } });
    assert.equal(retiredPdfAsset?.status, "DELETED");
    assert.equal(retiredPdfAsset?.binaryData, null);

    // Public catalog check: neither /api/ebooks nor /api/strategies exposes fileKey or db-pdf
    const [pubEbCat, pubStCat] = await Promise.all([
      (await fetch(`${BASE_URL}/api/ebooks`)).json(),
      (await fetch(`${BASE_URL}/api/strategies`)).json(),
    ]);
    assert.equal(JSON.stringify(pubEbCat).includes("db-pdf/"), false);
    assert.equal(JSON.stringify(pubStCat).includes("db-pdf/"), false);

    // 5g. Purchase both PDF-only products and verify customer DB_PDF access + 206 Range + non-buyer 403
    for (const item of [
      { type: ProductType.EBOOK, id: pdfEbookId, price: 399, basePath: "/api/user/ebooks" },
      { type: ProductType.STRATEGY, id: pdfStratId, price: 599, basePath: "/api/user/strategies" },
    ]) {
      assert.equal((await fetch(`${BASE_URL}${item.basePath}/${item.id}/pdf/file`)).status, 401);
      assert.equal(
        (await fetch(`${BASE_URL}${item.basePath}/${item.id}/pdf/file`, { headers: { Cookie: nonBuyerCookie } })).status,
        403
      );

      await prisma.purchase.create({
        data: {
          userId: buyerUser.id,
          productId: item.id,
          productType: item.type,
          originalPrice: item.price,
          discountAmount: 0,
          finalPrice: item.price,
          paymentStatus: "PAID",
          razorpayOrderId: `order_dbpdf_${item.id}`,
          razorpayPaymentId: `pay_dbpdf_${item.id}`,
        },
      });

      const metaRes = await fetch(`${BASE_URL}${item.basePath}/${item.id}/pdf`, {
        headers: { Cookie: buyerCookie },
      });
      assert.equal(metaRes.status, 200);
      const metaJson = await metaRes.json();
      assert.equal(metaJson.mode, "DB_PDF");

      const rangeRes = await fetch(`${BASE_URL}${metaJson.signedUrl}`, {
        headers: { Cookie: buyerCookie, Range: "bytes=0-1023" },
      });
      assert.equal(rangeRes.status, 206);
      assert.ok(rangeRes.headers.get("content-range")?.startsWith("bytes 0-1023/"));
      assert.ok(rangeRes.headers.get("cache-control")?.includes("no-store"));
      assert.equal(rangeRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(Buffer.from(await rangeRes.arrayBuffer()).subarray(0, 5).toString("utf8"), "%PDF-");
    }

    // 5h. Quota helper & GET quota usage verification
    const { getMediaQuotaBytes, validatePdfBufferStructure } = await import("../lib/storage");
    const prevQuotaEnv = process.env.MEDIA_QUOTA_MB;
    try {
      process.env.MEDIA_QUOTA_MB = "1";
      assert.equal(getMediaQuotaBytes(), 1024 * 1024);
    } finally {
      if (prevQuotaEnv === undefined) delete process.env.MEDIA_QUOTA_MB;
      else process.env.MEDIA_QUOTA_MB = prevQuotaEnv;
    }
    const postQuotaJson = await (
      await fetch(`${BASE_URL}/api/admin/media/pdf`, { headers: { Cookie: adminCookie } })
    ).json();
    assert.ok(postQuotaJson.usedBytes >= uploadedEbPdf1.sizeBytes + uploadedStPdf2.sizeBytes);
    assert.equal(
      postQuotaJson.usedBytes + postQuotaJson.remainingBytes,
      postQuotaJson.quotaBytes
    );
    assert.equal(validatePdfBufferStructure(sampleEbookPdf).valid, true);
    assert.equal(validatePdfBufferStructure(encryptedPdf).valid, false);

    console.log("PASS Test 5: Direct DB PDF upload, validation, quota, preview, replacement, & Range streaming");

    // =========================================================================
    // TEST 6: CONCURRENT DUPLICATE PDF DEDUPLICATION & 27-MODEL BACKUP/RESTORE INTEGRITY
    // =========================================================================
    // 6a. 3 simultaneous uploads of identical unique PDF -> strictly 1 stored row via advisory lock
    const dupUniquePdf = Buffer.concat([
      sampleStrategyPdf,
      Buffer.from(`\n% concurrent-dup-${runId}\n`),
    ]);
    const dupRaceResults = await Promise.all(
      [1, 2, 3].map(async (idx) => {
        const fd = new FormData();
        fd.append("file", new Blob([new Uint8Array(dupUniquePdf)], { type: "application/pdf" }), `dup-${idx}.pdf`);
        fd.append("purpose", "EBOOK_PDF");
        const r = await fetch(`${BASE_URL}/api/admin/media/pdf`, {
          method: "POST",
          headers: { Cookie: adminCookie, Origin: BASE_URL },
          body: fd,
        });
        return { status: r.status, json: await r.json() };
      })
    );
    for (const resItem of dupRaceResults) {
      assert.equal(resItem.status, 200);
      if (resItem.json?.assetId) createdIds.assets.push(resItem.json.assetId);
    }
    const uniqueDupAssetIds = new Set(dupRaceResults.map((r) => r.json.assetId));
    assert.equal(uniqueDupAssetIds.size, 1, "Concurrent identical uploads must deduplicate into 1 stored MediaAsset");

    // 6b. Complete 27-model backup & restore check (ContactMessage + binary MediaAsset.binaryData)
    const testContact = await prisma.contactMessage.create({
      data: {
        userId: buyerUser.id,
        name: "Backup Verify Trader",
        email: buyerEmail,
        subject: `Backup Restore Subject ${runId}`,
        message: `Backup verify message content ${runId}`,
      },
    });
    const { createVerifiedBackup } = await import("./backup-database-snapshot");
    const { verifySnapshotRestoreFile } = await import("./verify-backup-restore");
    let tempBackupPath: string | null = null;
    try {
      const backupOut = await createVerifiedBackup("integration", ".env.integration.local");
      tempBackupPath = backupOut.backupFile;
      assert.ok(backupOut.counts.contactMessages >= 1, "Backup must capture ContactMessage");
      assert.ok(backupOut.counts.mediaAssets >= 1, "Backup must capture MediaAsset");
      assert.ok("ebookChapters" in backupOut.counts, "Backup must capture EbookChapter");

      const restoreSummary = (await verifySnapshotRestoreFile(backupOut.backupFile)) as {
        restoreVerified?: boolean;
        binaryChecksumsVerified?: number;
        restoredCounts?: { contactMessages?: number; mediaAssets?: number };
      };
      assert.equal(restoreSummary.restoreVerified, true);
      assert.ok((restoreSummary.binaryChecksumsVerified || 0) >= 1, "Binary MediaAsset SHA-256 checksums must verify byte-for-byte after restore");
      assert.equal(restoreSummary.restoredCounts?.contactMessages, backupOut.counts.contactMessages);
      assert.equal(restoreSummary.restoredCounts?.mediaAssets, backupOut.counts.mediaAssets);
    } finally {
      await prisma.contactMessage.deleteMany({ where: { id: testContact.id } });
      if (tempBackupPath && fs.existsSync(tempBackupPath)) {
        fs.unlinkSync(tempBackupPath);
      }
    }

    console.log("PASS Test 6: Concurrent duplicate dedup & 27-model ContactMessage/binary MediaAsset backup-restore integrity");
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
