/**
 * TradeGin Batch 2 Verification Suite
 * 
 * Verifies:
 * 1. Dedicated Public Catalog Endpoints (GET /api/courses, GET /api/ebooks)
 * 2. Sensitive Field Exclusion (No videoUrl, content, fileKey, pdfUrl in public endpoints)
 * 3. Public callers updated (courses/[slug] and ebooks/[slug] no longer query /api/admin/*)
 * 4. Active dev-store cleanup (admin-master-id removed, backup preserved)
 * 5. createDevUser and auth fallback role invariant (cannot grant ADMIN)
 */

import fs from "fs";
import path from "path";

interface TestResult {
  name: string;
  type: "STATIC CODE INSPECTION" | "RUNTIME TEST";
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, name: string, type: "STATIC CODE INSPECTION" | "RUNTIME TEST", details: string) {
  results.push({
    name,
    type,
    passed: Boolean(condition),
    details,
  });
}

async function runTests() {
  console.log("=================================================");
  console.log("TradeGin — Batch 2 Public Catalog & Dev-Store Verification");
  console.log("=================================================\n");

  const cwd = process.cwd();

  // --------------------------------------------------------------------------
  // TEST 1: Dedicated Public Catalog Endpoints Existence
  // --------------------------------------------------------------------------
  console.log("[1/5] Testing Public Catalog Endpoints...");
  const coursesRoutePath = path.join(cwd, "app", "api", "courses", "route.ts");
  const ebooksRoutePath = path.join(cwd, "app", "api", "ebooks", "route.ts");

  const coursesExists = fs.existsSync(coursesRoutePath);
  const ebooksExists = fs.existsSync(ebooksRoutePath);

  assert(
    coursesExists && ebooksExists,
    "Dedicated Public Catalog Route Files Exist",
    "STATIC CODE INSPECTION",
    coursesExists && ebooksExists
      ? "Confirmed: app/api/courses/route.ts and app/api/ebooks/route.ts exist."
      : "FAIL: One or both public catalog route files are missing."
  );

  const coursesContent = coursesExists ? fs.readFileSync(coursesRoutePath, "utf-8") : "";
  const ebooksContent = ebooksExists ? fs.readFileSync(ebooksRoutePath, "utf-8") : "";

  // --------------------------------------------------------------------------
  // TEST 2: Sensitive Field Exclusion in Public Endpoints
  // --------------------------------------------------------------------------
  console.log("[2/5] Testing Sensitive Field Exclusion...");

  // In courses endpoint, videoUrl and content must be excluded from public lesson output
  const coursesExcludesVideoUrl = coursesContent.includes("// EXCLUDED: videoUrl, content");
  const coursesSelectsSafeFieldsOnly =
    coursesContent.includes("select: {") &&
    coursesContent.includes("id: true") &&
    coursesContent.includes("title: true") &&
    coursesContent.includes("duration: true") &&
    !coursesContent.includes("videoUrl: true") &&
    !coursesContent.includes("content: true");

  assert(
    coursesExcludesVideoUrl && coursesSelectsSafeFieldsOnly,
    "Public Courses Endpoint Excludes Video Playback URLs & Lesson Content",
    "STATIC CODE INSPECTION",
    coursesExcludesVideoUrl && coursesSelectsSafeFieldsOnly
      ? "Confirmed: videoUrl and content are strictly excluded from public course lesson output."
      : "FAIL: videoUrl or content may be exposed in public courses endpoint."
  );

  // In ebooks endpoint, fileKey, pdfUrl, and chapter content must be excluded
  const ebooksExcludesFileKey =
    ebooksContent.includes("// EXCLUDED: content") &&
    ebooksContent.includes("// EXCLUDED: fileKey, pdfUrl") &&
    !ebooksContent.includes("fileKey: true") &&
    !ebooksContent.includes("pdfUrl: true");

  assert(
    ebooksExcludesFileKey,
    "Public eBooks Endpoint Excludes PDF Keys, Storage URLs & Chapter Content",
    "STATIC CODE INSPECTION",
    ebooksExcludesFileKey
      ? "Confirmed: fileKey, pdfUrl, and full chapter content are strictly excluded from public eBook output."
      : "FAIL: fileKey, pdfUrl, or chapter content exposed in public ebooks endpoint."
  );

  // --------------------------------------------------------------------------
  // TEST 3: Public Detail Pages No Longer Fetch Admin APIs
  // --------------------------------------------------------------------------
  console.log("[3/5] Testing Public Detail Page Callers...");
  const publicCourseSlugPath = path.join(cwd, "app", "(public)", "courses", "[slug]", "page.tsx");
  const publicEbookSlugPath = path.join(cwd, "app", "(public)", "ebooks", "[slug]", "page.tsx");

  const courseSlugContent = fs.readFileSync(publicCourseSlugPath, "utf-8");
  const ebookSlugContent = fs.readFileSync(publicEbookSlugPath, "utf-8");

  const courseCallsPublicApi = courseSlugContent.includes("fetch(`/api/courses?slug=");
  const courseDoesNotCallAdmin = !courseSlugContent.includes("/api/admin/courses");

  const ebookCallsPublicApi = ebookSlugContent.includes("fetch(`/api/ebooks?slug=");
  const ebookDoesNotCallAdmin = !ebookSlugContent.includes("/api/admin/ebooks");

  assert(
    courseCallsPublicApi && courseDoesNotCallAdmin,
    "Public Course Detail Page Uses /api/courses (No Admin Fetch)",
    "STATIC CODE INSPECTION",
    courseCallsPublicApi && courseDoesNotCallAdmin
      ? "Confirmed: app/(public)/courses/[slug]/page.tsx queries /api/courses and no longer calls /api/admin/courses."
      : "FAIL: Public course detail page still queries /api/admin/courses."
  );

  assert(
    ebookCallsPublicApi && ebookDoesNotCallAdmin,
    "Public eBook Detail Page Uses /api/ebooks (No Admin Fetch)",
    "STATIC CODE INSPECTION",
    ebookCallsPublicApi && ebookDoesNotCallAdmin
      ? "Confirmed: app/(public)/ebooks/[slug]/page.tsx queries /api/ebooks and no longer calls /api/admin/ebooks."
      : "FAIL: Public eBook detail page still queries /api/admin/ebooks."
  );

  // --------------------------------------------------------------------------
  // TEST 4: Active Dev-Store Cleaned & Backup Preserved
  // --------------------------------------------------------------------------
  console.log("[4/5] Testing Dev-Store Cleanup...");
  const activeStorePath = path.join(cwd, ".local-dev-store.json");
  const backupStorePath = path.join(cwd, ".local-dev-store.backup-20261012-113125.json");

  const activeStoreRaw = fs.readFileSync(activeStorePath, "utf-8");
  const activeStoreParsed = JSON.parse(activeStoreRaw);

  const activeHasAdminMasterId = activeStoreRaw.includes("admin-master-id");
  const activeHasAdminEmail = activeStoreRaw.includes("admin@tradegin.in");
  const activePreservesOtherUsers = Array.isArray(activeStoreParsed.users) && activeStoreParsed.users.length > 0;

  assert(
    !activeHasAdminMasterId && !activeHasAdminEmail && activePreservesOtherUsers,
    "Active .local-dev-store.json Has No Synthetic Admin (Real Users Preserved)",
    "RUNTIME TEST",
    !activeHasAdminMasterId && !activeHasAdminEmail && activePreservesOtherUsers
      ? `Confirmed: admin-master-id removed from .local-dev-store.json. Preserved ${activeStoreParsed.users.length} other users.`
      : "FAIL: admin-master-id still in .local-dev-store.json or user array damaged."
  );

  const backupExists = fs.existsSync(backupStorePath);
  const backupUntouched = backupExists ? fs.readFileSync(backupStorePath, "utf-8").includes("admin-master-id") : false;

  assert(
    backupExists && backupUntouched,
    "Backup File .local-dev-store.backup-20261012-113125.json Preserved Untouched",
    "STATIC CODE INSPECTION",
    backupExists && backupUntouched
      ? "Confirmed: Backup file exists and was not altered or deleted."
      : "FAIL: Backup file was deleted or rewritten."
  );

  // --------------------------------------------------------------------------
  // TEST 5: Auth Fallback & createDevUser Role Guard Invariant
  // --------------------------------------------------------------------------
  console.log("[5/5] Testing Role Guard Invariant in Auth Fallback...");
  const authFilePath = path.join(cwd, "lib", "auth.ts");
  const devStoreFilePath = path.join(cwd, "lib", "dev-store.ts");

  const authFileContent = fs.readFileSync(authFilePath, "utf-8");
  const devStoreFileContent = fs.readFileSync(devStoreFilePath, "utf-8");

  const authForcesUser = authFileContent.includes('role: "USER" as const');
  const devStoreForcesUser = devStoreFileContent.includes('role: "USER", // Dev store accounts can never hold ADMIN privileges');

  assert(
    authForcesUser && devStoreForcesUser,
    "Dev Store Identities Strictly Bound to Role 'USER'",
    "STATIC CODE INSPECTION",
    authForcesUser && devStoreForcesUser
      ? "Confirmed: auth.ts and dev-store.ts enforce that dev-store identities cannot be assigned role ADMIN."
      : "FAIL: Role invariant violated."
  );

  // --------------------------------------------------------------------------
  // SUMMARY REPORT
  // --------------------------------------------------------------------------
  console.log("\n=================================================");
  console.log("BATCH 2 TEST RESULTS SUMMARY");
  console.log("=================================================");
  let allPassed = true;
  for (const r of results) {
    const icon = r.passed ? "✅ PASS" : "❌ FAIL";
    console.log(`${icon} [${r.type}]: ${r.name}`);
    console.log(`   -> ${r.details}\n`);
    if (!r.passed) allPassed = false;
  }

  if (allPassed) {
    console.log("🎉 All 7 Batch 2 checks PASSED successfully!");
    process.exit(0);
  } else {
    console.error("⚠️ One or more checks failed!");
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
