/**
 * TradeGin — Device Uploads & Protected Media Content Security Test Suite
 *
 * Covers:
 * 1. File type, size, filename traversal, & magic-byte header validation
 * 2. Randomized object keys & fail-closed storage configuration checks
 * 3. Client bundle & watermark PII/secret leak inspection
 * 4. Isolated PostgreSQL (ep-old-waterfall-azz1r93i) MediaAsset binding, cross-product IDOR
 *    prevention, asset replacement retirement, & protected PDF/video route enforcement
 *    against live `next start` HTTP server.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { createRequire } from "module";
import { MediaAssetStatus, MediaPurpose, MediaVisibility } from "@prisma/client";
import {
  generateObjectKey,
  isPrivateStorageKey,
  isPublicStorageKey,
  isStorageConfigured,
  isValidStorageObjectKey,
  matchesExpectedMagicBytes,
  validateUploadRequest,
} from "../lib/storage";
import {
  extractBundledPdfId,
  isBundledPdfKey,
  listRegisteredBundledPdfs,
  resolveBundledPdfFile,
} from "../lib/bundled-pdfs";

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

function parseEnv(rel: string): Record<string, string> {
  const full = path.resolve(process.cwd(), rel);
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

async function waitForServer(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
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
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookies.join("; ") },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/dashboard` }),
  });
  cookies = mergeCookies(cookies, loginRes.headers.getSetCookie?.() || []);
  return cookies.join("; ");
}

async function main() {
  console.log("=================================================================");
  console.log(" TradeGin — Device Uploads & Protected Content Test Suite");
  console.log("=================================================================\n");

  // -------------------------------------------------------------------------
  // PART 1: Pure Unit & Security Validation Tests
  // -------------------------------------------------------------------------
  assert(
    "Invalid executable MIME type rejected for PDF upload",
    !validateUploadRequest({
      purpose: MediaPurpose.EBOOK_PDF,
      fileName: "malware.exe",
      mimeType: "application/x-msdownload",
      sizeBytes: 1024,
    }).valid
  );

  assert(
    "Oversized cover image (>5MB) rejected cleanly",
    !validateUploadRequest({
      purpose: MediaPurpose.EBOOK_COVER,
      fileName: "huge.png",
      mimeType: "image/png",
      sizeBytes: 6 * 1024 * 1024,
    }).valid
  );

  assert(
    "Oversized PDF (>100MB) rejected cleanly",
    !validateUploadRequest({
      purpose: MediaPurpose.EBOOK_PDF,
      fileName: "huge.pdf",
      mimeType: "application/pdf",
      sizeBytes: 101 * 1024 * 1024,
    }).valid
  );

  assert(
    "Oversized course video (>500MB) rejected cleanly",
    !validateUploadRequest({
      purpose: MediaPurpose.COURSE_VIDEO,
      fileName: "huge.mp4",
      mimeType: "video/mp4",
      sizeBytes: 501 * 1024 * 1024,
    }).valid
  );

  assert(
    "Valid PDF upload passes validation",
    validateUploadRequest({
      purpose: MediaPurpose.EBOOK_PDF,
      fileName: "price-action-playbook.pdf",
      mimeType: "application/pdf",
      sizeBytes: 5 * 1024 * 1024,
    }).valid
  );

  const traversedKey = generateObjectKey(
    MediaPurpose.EBOOK_PDF,
    "../../etc/passwd?hack=1.pdf",
    "application/pdf"
  );
  assert(
    "Generated object key randomizes UUID prefix and strips path traversal",
    isPrivateStorageKey(traversedKey) &&
      !traversedKey.includes("..") &&
      traversedKey.startsWith("private/ebooks/") &&
      traversedKey.endsWith(".pdf")
  );

  assert(
    "Key validator blocks traversal and unapproved paths",
    !isValidStorageObjectKey("private/ebooks/../secret.pdf") &&
      !isValidStorageObjectKey("/etc/passwd") &&
      !isPublicStorageKey("private/ebooks/abc-123.pdf")
  );

  // Magic-byte verification
  const realPdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
  const spoofExeHeader = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // MZ...
  const realPngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const realMp4Header = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]); // ....ftyp
  assert(
    "Magic-byte verifier accepts real PDF/PNG/MP4 and rejects spoofed MZ executable",
    matchesExpectedMagicBytes(realPdfHeader, "application/pdf") &&
      !matchesExpectedMagicBytes(spoofExeHeader, "application/pdf") &&
      matchesExpectedMagicBytes(realPngHeader, "image/png") &&
      matchesExpectedMagicBytes(realMp4Header, "video/mp4") &&
      !matchesExpectedMagicBytes(realPdfHeader, "video/mp4")
  );

  assert(
    "Storage configuration fails closed when R2/S3 env vars are unset",
    !isStorageConfigured()
  );

  // Static client privacy & security inspection
  const root = process.cwd();
  const shieldSrc = fs.readFileSync(
    path.join(root, "components/security/ContentProtectionShield.tsx"),
    "utf-8"
  );
  const pdfViewerSrc = fs.readFileSync(
    path.join(root, "components/reader/ProtectedPdfViewer.tsx"),
    "utf-8"
  );
  const uploaderSrc = fs.readFileSync(
    path.join(root, "components/admin/AdminMediaUploader.tsx"),
    "utf-8"
  );

  assert(
    "Watermark masks email rather than rendering raw session email/phone PII",
    !shieldSrc.includes("session?.user?.email || session") &&
      shieldSrc.includes("maskedEmail") &&
      shieldSrc.includes("@media print")
  );
  assert(
    "ProtectedPdfViewer has no native download/print buttons & renders canvas",
    pdfViewerSrc.includes("<canvas") &&
      !pdfViewerSrc.includes("download=") &&
      !pdfViewerSrc.includes("window.print")
  );
  assert(
    "Client uploader contains zero storage secret references",
    !uploaderSrc.includes("SECRET_ACCESS_KEY") && !uploaderSrc.includes("R2_ACCESS_KEY_ID")
  );

  // -------------------------------------------------------------------------
  // PART 2: Live next start + Disposable Neon DB (ep-old-waterfall-azz1r93i) Tests
  // -------------------------------------------------------------------------
  const integ = parseEnv(".env.integration.local");
  const dbHost = new URL(integ.DIRECT_URL).host;
  if (dbHost !== "ep-old-waterfall-azz1r93i.c-3.ap-southeast-1.aws.neon.tech") {
    throw new Error(`SAFETY ABORT: Unexpected DB host ${dbHost}`);
  }

  const prisma = new PrismaClient({ datasources: { db: { url: integ.DIRECT_URL } } });
  const port = 3466;
  const base = `http://127.0.0.1:${port}`;
  const runTag = `med_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;

  const proc = spawn("node", [path.join("node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: integ.DATABASE_URL,
      DIRECT_URL: integ.DIRECT_URL,
      AUTH_SECRET: integ.AUTH_SECRET || "test_auth_secret_0123456789abcdef",
      NEXTAUTH_SECRET: integ.NEXTAUTH_SECRET || "test_auth_secret_0123456789abcdef",
      AUTH_TRUST_HOST: "true",
      NEXTAUTH_URL: base,
      NEXT_PUBLIC_APP_URL: base,
      // Explicitly ensure storage unconfigured for fail-closed API tests:
      R2_ACCOUNT_ID: "",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
      R2_PRIVATE_BUCKET: "",
      STORAGE_ENDPOINT: "",
      STORAGE_ACCESS_KEY_ID: "",
      STORAGE_SECRET_ACCESS_KEY: "",
      STORAGE_PRIVATE_BUCKET: "",
    },
    stdio: "ignore",
  });

  const userIds: string[] = [];
  const assetIds: string[] = [];
  let ebookId = "";
  let ebook2Id = "";
  let bundledEb1Id = "";
  let bundledEb2Id = "";
  let courseId = "";
  let course2Id = "";
  let categoryId = "";

  try {
    await waitForServer(base);

    const adminEmail = `${runTag}_admin@test.tradegin.local`;
    const buyerEmail = `${runTag}_buyer@test.tradegin.local`;
    const unpurchasedEmail = `${runTag}_user@test.tradegin.local`;
    const pw = "StrongPass#2026!";

    for (const [email, name] of [
      [adminEmail, "Media Admin"],
      [buyerEmail, "Entitled Buyer"],
      [unpurchasedEmail, "Unpurchased User"],
    ]) {
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password: pw }),
      });
    }

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    const buyerUser = await prisma.user.findUniqueOrThrow({ where: { email: buyerEmail } });
    const unpurchasedUser = await prisma.user.findUniqueOrThrow({ where: { email: unpurchasedEmail } });
    userIds.push(adminUser.id, buyerUser.id, unpurchasedUser.id);

    await prisma.user.update({ where: { id: adminUser.id }, data: { role: "ADMIN" } });

    const [adminCookie, buyerCookie, unpurchCookie] = await Promise.all([
      loginSession(base, adminEmail, pw),
      loginSession(base, buyerEmail, pw),
      loginSession(base, unpurchasedEmail, pw),
    ]);

    // 1. Authorization: Unauthenticated & ordinary USER cannot initialize uploads
    const unauthInit = await fetch(`${base}/api/admin/uploads/init`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ purpose: "EBOOK_PDF", fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1000 }),
    });
    const userInit = await fetch(`${base}/api/admin/uploads/init`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: unpurchCookie },
      body: JSON.stringify({ purpose: "EBOOK_PDF", fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1000 }),
    });
    assert(
      "Upload init rejects unauthenticated (401) & ordinary USER (403)",
      unauthInit.status === 401 && userInit.status === 403
    );

    // 2. Storage unconfigured fails closed with 503 STORAGE_NOT_CONFIGURED (ADMIN caller)
    const adminUnconfigInit = await fetch(`${base}/api/admin/uploads/init`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ purpose: "EBOOK_PDF", fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1000 }),
    });
    const unconfigJson = (await adminUnconfigInit.json()) as { code?: string };
    assert(
      "Upload init fails closed with 503 STORAGE_NOT_CONFIGURED when bucket keys are absent",
      adminUnconfigInit.status === 503 && unconfigJson.code === "STORAGE_NOT_CONFIGURED"
    );

    // 3. Public media proxy rejects private object keys (403)
    const privViaPublic = await fetch(`${base}/api/media/public?key=private/ebooks/11111111-1111-1111-1111-111111111111-test.pdf`);
    assert(
      "Public media route rejects private/ storage keys with 403",
      privViaPublic.status === 403
    );

    // 4. Create verified MediaAsset fixtures + Products + Purchase in DB
    const cat = await prisma.category.create({
      data: { name: `Media Cat ${runTag}`, slug: `med-cat-${runTag}`, active: true },
    });
    categoryId = cat.id;

    const pdfKey1 = generateObjectKey(MediaPurpose.EBOOK_PDF, "secret-guide.pdf", "application/pdf");
    const vidKey1 = generateObjectKey(MediaPurpose.COURSE_VIDEO, "lesson-one.mp4", "video/mp4");
    const vidKey2 = generateObjectKey(MediaPurpose.COURSE_VIDEO, "other-course.mp4", "video/mp4");

    const [pdfAsset, vidAsset1, vidAsset2] = await Promise.all([
      prisma.mediaAsset.create({
        data: {
          objectKey: pdfKey1,
          purpose: MediaPurpose.EBOOK_PDF,
          status: MediaAssetStatus.READY,
          visibility: MediaVisibility.PRIVATE,
          mimeType: "application/pdf",
          originalName: "secret-guide.pdf",
          sizeBytes: 204800,
          uploadedByUserId: adminUser.id,
          verifiedAt: new Date(),
        },
      }),
      prisma.mediaAsset.create({
        data: {
          objectKey: vidKey1,
          purpose: MediaPurpose.COURSE_VIDEO,
          status: MediaAssetStatus.READY,
          visibility: MediaVisibility.PRIVATE,
          mimeType: "video/mp4",
          originalName: "lesson-one.mp4",
          sizeBytes: 1048576,
          uploadedByUserId: adminUser.id,
          verifiedAt: new Date(),
        },
      }),
      prisma.mediaAsset.create({
        data: {
          objectKey: vidKey2,
          purpose: MediaPurpose.COURSE_VIDEO,
          status: MediaAssetStatus.READY,
          visibility: MediaVisibility.PRIVATE,
          mimeType: "video/mp4",
          originalName: "other-course.mp4",
          sizeBytes: 2048576,
          uploadedByUserId: adminUser.id,
          verifiedAt: new Date(),
        },
      }),
    ]);
    assetIds.push(pdfAsset.id, vidAsset1.id, vidAsset2.id);

    // ADMIN creates eBook bound to pdfAsset via API
    const createEbRes = await fetch(`${base}/api/admin/ebooks`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `Protected PDF Guide ${runTag}`,
        shortDescription: "Detailed trading playbook in PDF format.",
        description: "Comprehensive trading playbook delivered via protected PDF canvas reader.",
        price: 499,
        category: cat.name,
        pdfAssetId: pdfAsset.id,
        pages: 140,
        chapters: [{ title: "Intro", content: "Chapter backup content", order: 1 }],
      }),
    });
    const createEbJson = (await createEbRes.json()) as { success?: boolean; ebook?: { id: string; slug: string } };
    ebookId = createEbJson.ebook?.id || "";
    assert("ADMIN links verified READY PDF MediaAsset cleanly on eBook create", Boolean(createEbJson.success && ebookId));

    // Attempt cross-product IDOR reuse of pdfAsset on a second eBook -> must fail 400!
    const reuseAssetRes = await fetch(`${base}/api/admin/ebooks`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `Hijacked PDF Book ${runTag}`,
        shortDescription: "Attempt to bind another book's private PDF.",
        description: "Security check verifying asset ownership cannot be reused across products.",
        price: 299,
        category: cat.name,
        pdfAssetId: pdfAsset.id,
      }),
    });
    assert("Binding another eBook's already-owned MediaAsset is rejected (400)", reuseAssetRes.status === 400);

    // Edit eBook title without specifying pdfUrl/pdfAssetId -> must PRESERVE uploaded fileKey!
    await fetch(`${base}/api/admin/ebooks`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        id: ebookId,
        title: `Updated Protected PDF Guide ${runTag}`,
      }),
    });
    const ebAfterEdit = await prisma.ebook.findUnique({ where: { id: ebookId } });
    assert(
      "Editing eBook without changing PDF preserves existing uploaded fileKey & fileName",
      ebAfterEdit?.fileKey === pdfKey1 && ebAfterEdit?.fileName === "secret-guide.pdf"
    );

    // ADMIN creates Course 1 (with vidAsset1) & Course 2 (with vidAsset2)
    const createCs1Res = await fetch(`${base}/api/admin/courses`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `Uploaded Video Masterclass ${runTag}`,
        shortDescription: "Video masterclass with private uploaded MP4 lessons.",
        description: "Full uploaded video course verifying short-lived signed stream access.",
        price: 999,
        category: cat.name,
        lessons: [
          {
            title: "Lesson 1: Private MP4",
            videoAssetId: vidAsset1.id,
            duration: "12:00",
            isFree: false,
            content: "Lesson notes",
          },
          {
            title: "Lesson 2: Legacy URL Compatibility",
            videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
            duration: "10:00",
            isFree: false,
            content: "Legacy URL lesson",
          },
        ],
      }),
    });
    const createCs1Json = (await createCs1Res.json()) as {
      success?: boolean;
      course?: { id: string; lessons?: Array<{ id: string }> };
    };
    courseId = createCs1Json.course?.id || "";
    const cs1Lesson1Id = createCs1Json.course?.lessons?.[0]?.id || "";
    const cs1Lesson2Id = createCs1Json.course?.lessons?.[1]?.id || "";
    assert("ADMIN creates Course linking private videoKey lesson & legacy URL lesson", Boolean(courseId && cs1Lesson1Id && cs1Lesson2Id));

    const createCs2Res = await fetch(`${base}/api/admin/courses`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `Other Course ${runTag}`,
        shortDescription: "Second course for cross-course lesson tampering test.",
        description: "Ensures buyer of Course 1 cannot request lessons of Course 2.",
        price: 999,
        category: cat.name,
        lessons: [{ title: "Other Lesson", videoAssetId: vidAsset2.id, duration: "15:00", isFree: false }],
      }),
    });
    const createCs2Json = (await createCs2Res.json()) as { course?: { id: string; lessons?: Array<{ id: string }> } };
    course2Id = createCs2Json.course?.id || "";
    const cs2LessonId = createCs2Json.course?.lessons?.[0]?.id || "";

    // Also create legacy external-URL eBook for backward compatibility test
    const legacyEb = await prisma.ebook.create({
      data: {
        title: `Legacy URL eBook ${runTag}`,
        slug: `legacy-eb-${runTag}`,
        shortDescription: "Legacy external URL PDF compatibility test.",
        description: "Ensures existing external URL eBooks keep working seamlessly.",
        price: 199,
        fileKey: "https://example.com/legacy-guide.pdf",
        categoryId: cat.id,
        active: true,
      },
    });
    ebook2Id = legacyEb.id;

    // Grant buyer PAID purchases on ebookId, legacyEb.id, and courseId (NOT course2Id)
    await prisma.purchase.createMany({
      data: [
        {
          userId: buyerUser.id,
          productId: ebookId,
          productType: "EBOOK",
          originalPrice: 499,
          finalPrice: 499,
          paymentStatus: "PAID",
          razorpayOrderId: `ord_eb_${runTag}`,
        },
        {
          userId: buyerUser.id,
          productId: ebook2Id,
          productType: "EBOOK",
          originalPrice: 199,
          finalPrice: 199,
          paymentStatus: "PAID",
          razorpayOrderId: `ord_eb2_${runTag}`,
        },
        {
          userId: buyerUser.id,
          productId: courseId,
          productType: "COURSE",
          originalPrice: 999,
          finalPrice: 999,
          paymentStatus: "PAID",
          razorpayOrderId: `ord_cs_${runTag}`,
        },
      ],
    });

    // Public APIs MUST NOT leak fileKey, videoKey, or private names
    const [pubEbRes, pubCsRes] = await Promise.all([
      fetch(`${base}/api/ebooks`),
      fetch(`${base}/api/courses`),
    ]);
    const pubEbText = await pubEbRes.text();
    const pubCsText = await pubCsRes.text();
    assert(
      "Public catalog APIs never leak private fileKey, videoKey, or uploaded filenames",
      !pubEbText.includes(pdfKey1) &&
        !pubEbText.includes("secret-guide.pdf") &&
        !pubCsText.includes(vidKey1) &&
        !pubCsText.includes("lesson-one.mp4")
    );

    // Logged-out visitor & Unpurchased user denied PDF and video stream endpoints
    const [anonPdf, anonVid, unpurchPdf, unpurchVid] = await Promise.all([
      fetch(`${base}/api/user/ebooks/${ebookId}/pdf`),
      fetch(`${base}/api/user/courses/${courseId}/lessons/${cs1Lesson1Id}/stream`),
      fetch(`${base}/api/user/ebooks/${ebookId}/pdf`, { headers: { cookie: unpurchCookie } }),
      fetch(`${base}/api/user/courses/${courseId}/lessons/${cs1Lesson1Id}/stream`, { headers: { cookie: unpurchCookie } }),
    ]);
    assert(
      "Unauthenticated (401) & unpurchased (403) callers blocked from PDF and video stream routes",
      anonPdf.status === 401 && anonVid.status === 401 && unpurchPdf.status === 403 && unpurchVid.status === 403
    );

    // Entitled buyer gets pdfUrl=null + hasPdf=true on metadata endpoint
    const buyerEbMeta = (await (
      await fetch(`${base}/api/user/ebooks/${ebookId}`, { headers: { cookie: buyerCookie } })
    ).json()) as { ebook?: { pdfUrl: string | null; hasPdf: boolean; fileName?: string } };
    assert(
      "Entitled /api/user/ebooks/[id] keeps pdfUrl=null & returns hasPdf=true without raw storage key",
      buyerEbMeta.ebook?.pdfUrl === null &&
        buyerEbMeta.ebook?.hasPdf === true &&
        !JSON.stringify(buyerEbMeta).includes(pdfKey1)
    );

    // Entitled buyer requesting private R2 PDF when R2 secrets unset -> fails closed 503 (never falls back to public!)
    const buyerPrivatePdfRes = await fetch(`${base}/api/user/ebooks/${ebookId}/pdf`, {
      headers: { cookie: buyerCookie },
    });
    assert(
      "Private R2 PDF fails closed (503 STORAGE_NOT_CONFIGURED) when R2 secrets are absent",
      buyerPrivatePdfRes.status === 503
    );

    // Entitled buyer legacy URL PDF & legacy URL lesson still work cleanly (200)
    const [buyerLegacyPdf, buyerLegacyVid] = await Promise.all([
      fetch(`${base}/api/user/ebooks/${ebook2Id}/pdf`, { headers: { cookie: buyerCookie } }),
      fetch(`${base}/api/user/courses/${courseId}/lessons/${cs1Lesson2Id}/stream`, {
        headers: { cookie: buyerCookie },
      }),
    ]);
    assert(
      "Legacy external-URL eBook PDF & course lesson keep working seamlessly (200)",
      buyerLegacyPdf.status === 200 && buyerLegacyVid.status === 200
    );

    // Cross-course lesson ID tampering: buyer of Course 1 passing Course 2's lessonId -> rejected 404!
    const crossCourseAttempt = await fetch(
      `${base}/api/user/courses/${courseId}/lessons/${cs2LessonId}/stream`,
      { headers: { cookie: buyerCookie } }
    );
    assert(
      "Cross-course lesson ID tampering rejected (404)",
      crossCourseAttempt.status === 404
    );

    // Replacing PDF retires old MediaAsset cleanly
    const pdfKey2 = generateObjectKey(MediaPurpose.EBOOK_PDF, "v2-guide.pdf", "application/pdf");
    const pdfAsset2 = await prisma.mediaAsset.create({
      data: {
        objectKey: pdfKey2,
        purpose: MediaPurpose.EBOOK_PDF,
        status: MediaAssetStatus.READY,
        visibility: MediaVisibility.PRIVATE,
        mimeType: "application/pdf",
        originalName: "v2-guide.pdf",
        sizeBytes: 300000,
        uploadedByUserId: adminUser.id,
        verifiedAt: new Date(),
      },
    });
    assetIds.push(pdfAsset2.id);

    await fetch(`${base}/api/admin/ebooks`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ id: ebookId, pdfAssetId: pdfAsset2.id }),
    });
    const retiredAsset = await prisma.mediaAsset.findUnique({ where: { id: pdfAsset.id } });
    assert(
      "Replacing eBook PDF retires old MediaAsset to DELETED",
      retiredAsset?.status === MediaAssetStatus.DELETED
    );

    // 5. Bundled Private PDF Registry, Assignment & Protected Streaming Tests
    assert(
      "Bundled PDF registry allowlist blocks path traversal, unknown IDs, and arbitrary filenames",
      extractBundledPdfId("sample-price-action-playbook") === "sample-price-action-playbook" &&
        extractBundledPdfId("bundled:sample-risk-management-handbook") === "sample-risk-management-handbook" &&
        extractBundledPdfId("bundled:../secret") === null &&
        extractBundledPdfId("../../package.json") === null &&
        extractBundledPdfId("unknown-file") === null &&
        isBundledPdfKey("bundled:sample-price-action-playbook")
    );

    const bundledList = await listRegisteredBundledPdfs();
    const resolvedSample1 = await resolveBundledPdfFile("sample-price-action-playbook");
    const resolvedStrategy = await resolveBundledPdfFile("strategy");
    const resolvedEbook = await resolveBundledPdfFile("ebook");
    assert(
      "Registered bundled PDFs (strategy, ebook, samples) exist outside public/, pass %PDF- verification, & never expose server paths",
      bundledList.length >= 4 &&
        bundledList.every((b) => b.available) &&
        Boolean(resolvedSample1?.absolutePath && resolvedStrategy?.absolutePath && resolvedEbook?.absolutePath) &&
        (resolvedStrategy?.sizeBytes || 0) === 40737 &&
        (resolvedEbook?.sizeBytes || 0) === 132134 &&
        !JSON.stringify(bundledList).includes("private-assets")
    );

    // Public static paths to private PDFs MUST be unreachable (404)
    const [pubBundledProbe1, pubBundledProbe2, pubStratProbe, pubEbProbe] = await Promise.all([
      fetch(`${base}/private-assets/pdfs/sample-price-action-playbook.pdf`),
      fetch(`${base}/pdfs/sample-price-action-playbook.pdf`),
      fetch(`${base}/private-assets/pdfs/strategy.pdf`),
      fetch(`${base}/private-assets/pdfs/ebook.pdf`),
    ]);
    assert(
      "Private bundled PDFs cannot be accessed directly via public static URLs (404)",
      pubBundledProbe1.status === 404 &&
        pubBundledProbe2.status === 404 &&
        pubStratProbe.status === 404 &&
        pubEbProbe.status === 404
    );

    // /api/admin/media/bundled rejects anon & ordinary USER
    const [anonBundledList, userBundledList, adminBundledList, adminBadPreview, adminStratPrev, adminEbPrev] = await Promise.all([
      fetch(`${base}/api/admin/media/bundled`),
      fetch(`${base}/api/admin/media/bundled`, { headers: { cookie: unpurchCookie } }),
      fetch(`${base}/api/admin/media/bundled`, { headers: { cookie: adminCookie } }),
      fetch(`${base}/api/admin/media/bundled?preview=..%2F..%2Fpackage.json`, { headers: { cookie: adminCookie } }),
      fetch(`${base}/api/admin/media/bundled?preview=strategy`, { headers: { cookie: adminCookie } }),
      fetch(`${base}/api/admin/media/bundled?preview=ebook`, { headers: { cookie: adminCookie } }),
    ]);
    const adminBundledJson = (await adminBundledList.json()) as { success?: boolean; files?: Array<{ id: string }> };
    const stratPrevHeader = Buffer.from((await adminStratPrev.arrayBuffer()).slice(0, 5)).toString("ascii");
    const ebPrevHeader = Buffer.from((await adminEbPrev.arrayBuffer()).slice(0, 5)).toString("ascii");
    assert(
      "Admin bundled registry rejects 401/403, serves metadata & valid ADMIN previews for strategy/ebook, and rejects traversal (404)",
      anonBundledList.status === 401 &&
        userBundledList.status === 403 &&
        adminBundledList.status === 200 &&
        Boolean(adminBundledJson.success && adminBundledJson.files?.some((f) => f.id === "strategy") && adminBundledJson.files?.some((f) => f.id === "ebook")) &&
        adminBadPreview.status === 404 &&
        adminStratPrev.status === 200 &&
        adminEbPrev.status === 200 &&
        stratPrevHeader === "%PDF-" &&
        ebPrevHeader === "%PDF-"
    );

    // Admin cannot assign unregistered/traversal bundled key
    const invalidBundledCreate = await fetch(`${base}/api/admin/ebooks`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        title: `Bad Bundled Key ${runTag}`,
        shortDescription: "Attempt to bind non-allowlisted bundled PDF key.",
        description: "Must be rejected by server allowlist registry validation.",
        price: 299,
        category: cat.name,
        fileKey: "bundled:../etc/passwd",
      }),
    });
    assert(
      "Admin assigning non-allowlisted bundled PDF key is rejected (400)",
      invalidBundledCreate.status === 400
    );

    const [anonInitGet, userInitGet, adminInitGet, badCoverCreate] = await Promise.all([
      fetch(`${base}/api/admin/uploads/init`),
      fetch(`${base}/api/admin/uploads/init`, { headers: { cookie: unpurchCookie } }),
      fetch(`${base}/api/admin/uploads/init`, { headers: { cookie: adminCookie } }),
      fetch(`${base}/api/admin/ebooks`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: `Bad Cover Path ${runTag}`,
          shortDescription: "Attempt to pass path traversal cover image.",
          description: "Must be rejected by bundled cover path sanitization.",
          price: 299,
          category: cat.name,
          coverImage: "/covers/../../secret.png",
        }),
      }),
    ]);
    const adminInitJson = (await adminInitGet.json()) as { configured?: boolean };
    assert(
      "Upload status GET enforces ADMIN (401/403/200 configured=false) & rejects traversal /covers path (400)",
      anonInitGet.status === 401 &&
        userInitGet.status === 403 &&
        adminInitGet.status === 200 &&
        adminInitJson.configured === false &&
        badCoverCreate.status === 400
    );

    // Admin creates eBook 1 (PDF-only with 0 chapters & bundled /covers/... image) and eBook 2 (assigned 'ebook' PDF)
    const [createB1Res, createB2Res] = await Promise.all([
      fetch(`${base}/api/admin/ebooks`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: `Bundled Strategy Product ${runTag}`,
          shortDescription: "Paid trading playbook backed by bundled strategy PDF.",
          description: "Full strategy playbook delivered securely through bundled server streaming.",
          price: 499,
          category: cat.name,
          coverImage: "/covers/strategy-cover.jpg",
          fileKey: "bundled:strategy",
          pages: 12,
          chapters: [],
        }),
      }),
      fetch(`${base}/api/admin/ebooks`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: `Bundled eBook Product ${runTag}`,
          shortDescription: "Paid eBook backed by bundled ebook PDF.",
          description: "Separate paid guide verifying cross-product PDF entitlement isolation.",
          price: 599,
          category: cat.name,
          fileKey: "bundled:ebook",
          pages: 24,
        }),
      }),
    ]);
    const b1Json = (await createB1Res.json()) as { success?: boolean; ebook?: { id: string } };
    const b2Json = (await createB2Res.json()) as { success?: boolean; ebook?: { id: string } };
    bundledEb1Id = b1Json.ebook?.id || "";
    bundledEb2Id = b2Json.ebook?.id || "";
    assert(
      "ADMIN assigns registered bundled PDFs to distinct eBook products cleanly",
      Boolean(b1Json.success && bundledEb1Id && b2Json.success && bundledEb2Id)
    );

    // Purchase ONLY bundledEb1Id for buyerUser
    await prisma.purchase.create({
      data: {
        userId: buyerUser.id,
        productId: bundledEb1Id,
        productType: "EBOOK",
        originalPrice: 499,
        finalPrice: 499,
        paymentStatus: "PAID",
        razorpayOrderId: `ord_b1_${runTag}`,
      },
    });

    // Public catalog never leaks bundled: key
    const pubCatalogText = await (await fetch(`${base}/api/ebooks`)).text();
    assert(
      "Public /api/ebooks never leaks bundled: storage keys or local filenames",
      !pubCatalogText.includes("bundled:") && !pubCatalogText.includes("private-assets")
    );

    // Anon & non-buyer & buyer-on-unpurchased-eb2 must ALL be denied on both /pdf and /pdf/file!
    const [anonFileRes, unpurchFileRes, crossProdMetaRes, crossProdFileRes] = await Promise.all([
      fetch(`${base}/api/user/ebooks/${bundledEb1Id}/pdf/file`),
      fetch(`${base}/api/user/ebooks/${bundledEb1Id}/pdf/file`, { headers: { cookie: unpurchCookie } }),
      fetch(`${base}/api/user/ebooks/${bundledEb2Id}/pdf`, { headers: { cookie: buyerCookie } }),
      fetch(`${base}/api/user/ebooks/${bundledEb2Id}/pdf/file`, { headers: { cookie: buyerCookie } }),
    ]);
    assert(
      "Bundled PDF stream blocks anonymous (401), non-buyer (403), and buyer accessing another product (403)",
      anonFileRes.status === 401 &&
        unpurchFileRes.status === 403 &&
        crossProdMetaRes.status === 403 &&
        crossProdFileRes.status === 403
    );

    // Entitled buyer gets mode=BUNDLED_PDF metadata and valid PDF stream + 206 Range + strict headers!
    const buyerBundledMetaRes = await fetch(`${base}/api/user/ebooks/${bundledEb1Id}/pdf`, {
      headers: { cookie: buyerCookie },
    });
    const buyerBundledMeta = (await buyerBundledMetaRes.json()) as { mode?: string; signedUrl?: string };
    const [buyerFileFullRes, buyerFileRangeRes] = await Promise.all([
      fetch(`${base}${buyerBundledMeta.signedUrl || ""}`, { headers: { cookie: buyerCookie } }),
      fetch(`${base}${buyerBundledMeta.signedUrl || ""}`, {
        headers: { cookie: buyerCookie, range: "bytes=0-63" },
      }),
    ]);
    const fullBytes = new Uint8Array(await buyerFileFullRes.arrayBuffer());
    const fullHeader = Buffer.from(fullBytes.slice(0, 5)).toString("ascii");
    const rangeBytes = new Uint8Array(await buyerFileRangeRes.arrayBuffer());
    const cc = buyerFileFullRes.headers.get("cache-control") || "";
    const cd = buyerFileFullRes.headers.get("content-disposition") || "";
    assert(
      "Entitled buyer streams bundled PDF (200 %PDF-, 206 Range, inline, no-store, nosniff)",
      buyerBundledMeta.mode === "BUNDLED_PDF" &&
        buyerBundledMeta.signedUrl === `/api/user/ebooks/${bundledEb1Id}/pdf/file` &&
        buyerFileFullRes.status === 200 &&
        buyerFileFullRes.headers.get("content-type") === "application/pdf" &&
        buyerFileFullRes.headers.get("x-content-type-options") === "nosniff" &&
        cc.includes("no-store") &&
        cd === "inline" &&
        fullHeader === "%PDF-" &&
        buyerFileRangeRes.status === 206 &&
        rangeBytes.byteLength === 64
    );
  } finally {
    proc.kill();
    await prisma.purchase.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
    if (courseId || course2Id) {
      await prisma.courseLesson.deleteMany({
        where: { courseId: { in: [courseId, course2Id].filter(Boolean) } },
      }).catch(() => {});
      await prisma.course.deleteMany({
        where: { id: { in: [courseId, course2Id].filter(Boolean) } },
      }).catch(() => {});
    }
    if (ebookId || ebook2Id || bundledEb1Id || bundledEb2Id) {
      const ebIds = [ebookId, ebook2Id, bundledEb1Id, bundledEb2Id].filter(Boolean);
      await prisma.ebookChapter.deleteMany({
        where: { ebookId: { in: ebIds } },
      }).catch(() => {});
      await prisma.ebook.deleteMany({
        where: { id: { in: ebIds } },
      }).catch(() => {});
    }
    if (categoryId) {
      await prisma.category.deleteMany({ where: { id: categoryId } }).catch(() => {});
    }
    if (assetIds.length > 0) {
      await prisma.mediaAsset.deleteMany({ where: { id: { in: assetIds } } }).catch(() => {});
    }
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log("\n=================================================================");
  console.log(` Media Upload & Protection Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Media test suite failed:", err);
  process.exit(1);
});
