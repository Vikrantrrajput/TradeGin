/**
 * TradeGin — Phase 1 Demo Content Cleanup Script
 *
 * PURPOSE:
 * Purges developer demo content (eBooks, courses, lessons, chapters, demo coupons,
 * and unreferenced demo categories) from the PostgreSQL database while STRICTLY PRESERVING:
 * 1. System Administrator account(s) (`role = 'ADMIN'`)
 * 2. PlatformSetting records (referral amounts, min withdrawal, eligible types)
 * 3. Schema migration history (`_prisma_migrations`)
 * 4. Production financial, referral, and security audit infrastructure
 *
 * SAFETY GUARDS:
 * - Runs in DRY-RUN mode by default.
 * - Requires explicit environment variable CONFIRM_DEMO_PURGE="true" and flag --execute to delete.
 * - Inspects foreign key relations and EarningsLedger references before any deletion.
 * - Executes within an atomic database transaction.
 */

import { PrismaClient } from "@prisma/client";

const DEMO_EBOOK_IDS = [
  "eb-1", "eb-2", "eb-3", "eb-4", "eb-5", "eb-6", "eb-generic",
  "mastering-price-action-trading", "options-greeks-strategies",
  "risk-management-mindset", "technical-indicators-decoded",
  "swing-trading-strategies-equities", "candlestick-patterns-encyclopedia"
];
const DEMO_COURSE_IDS = [
  "cs-1", "cs-2", "cs-3", "cs-4", "cs-generic",
  "complete-stock-market-masterclass", "bank-nifty-options-playbook",
  "institutional-order-flow", "systematic-trading-beginners"
];
const DEMO_COUPON_CODES = ["TRADE100", "TRADE200", "FESTIVE25"];
const DEMO_CATEGORY_SLUGS = ["price-action", "options-trading", "technical-analysis", "psychology"];

// Prohibited database host patterns that can NEVER be targeted for demo cleanup
const PROHIBITED_HOST_PATTERNS = [
  /ep-wispy-mouse-aoy7hklb/i, // Neon Production project / branch
  /production/i,              // Any production indicator in hostname
  /tradegin-prod/i,
];

export async function runDemoContentCleanup(options: { dryRun?: boolean } = { dryRun: true }) {
  const isExecute = !options.dryRun && process.env.CONFIRM_DEMO_PURGE === "true";

  // Production Target Guard: Inspect active connection URL before connecting
  const rawDbUrl = process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!rawDbUrl) {
    throw new Error("Demo cleanup halted: DATABASE_URL environment variable is not defined.");
  }

  let targetHost = "unknown";
  try {
    const u = new URL(rawDbUrl);
    targetHost = u.host.toLowerCase();
  } catch {
    throw new Error("Demo cleanup halted: Invalid DATABASE_URL format.");
  }

  for (const pattern of PROHIBITED_HOST_PATTERNS) {
    if (pattern.test(targetHost)) {
      throw new Error(
        `CRITICAL SECURITY HALT: Demo content cleanup cannot target production!\n` +
        `  Target Host : ${targetHost}\n` +
        `  Violation   : Matches prohibited production host pattern (${pattern})\n` +
        `Cleanup operation aborted immediately to protect production data.`
      );
    }
  }

  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_STAGING_CLEANUP) {
    throw new Error(
      "CRITICAL SECURITY HALT: NODE_ENV is set to 'production'. Demo cleanup is strictly prohibited in production mode."
    );
  }

  const prisma = new PrismaClient();

  console.log("============================================================");
  console.log("   TradeGin V2 — Hardened Demo Content Cleanup Preparation");
  console.log(`   Mode: ${isExecute ? "🚨 LIVE EXECUTION" : "🔍 DRY RUN (Audit Only)"}`);
  console.log(`   Target Endpoint: ${targetHost} (Verified Non-Production)`);
  console.log("============================================================\n");

  try {
    // 1. Audit preservation items
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    const settingsCount = await prisma.platformSetting.count();
    console.log("🛡️ PRESERVATION VERIFICATION:");
    console.log(`   - Administrator Accounts Found: ${adminCount} (WILL BE PRESERVED)`);
    console.log(`   - Platform Configuration Settings: ${settingsCount} (WILL BE PRESERVED)`);

    if (adminCount === 0) {
      throw new Error(
        "Safety halt: No administrator account exists in database. Aborting cleanup to prevent unmanaged database state."
      );
    }

    // 2. Audit Demo Content Records
    const demoEbooks = await prisma.ebook.findMany({
      where: { OR: [{ id: { in: DEMO_EBOOK_IDS } }, { slug: { in: DEMO_EBOOK_IDS } }] },
      select: { id: true, title: true, slug: true },
    });
    const demoEbookIds = demoEbooks.map((b) => b.id);

    const demoCourses = await prisma.course.findMany({
      where: { OR: [{ id: { in: DEMO_COURSE_IDS } }, { slug: { in: DEMO_COURSE_IDS } }] },
      select: { id: true, title: true, slug: true },
    });
    const demoCourseIds = demoCourses.map((c) => c.id);

    const demoChapters = await prisma.ebookChapter.findMany({
      where: { ebookId: { in: demoEbookIds } },
      select: { id: true },
    });

    const demoLessons = await prisma.courseLesson.findMany({
      where: { courseId: { in: demoCourseIds } },
      select: { id: true },
    });

    const demoCoupons = await prisma.coupon.findMany({
      where: { code: { in: DEMO_COUPON_CODES } },
      select: { id: true, code: true },
    });
    const demoCouponIds = demoCoupons.map((cp) => cp.id);

    // Check synthetic demo purchases
    const allDemoProductIds = [...demoEbookIds, ...demoCourseIds, ...DEMO_EBOOK_IDS, ...DEMO_COURSE_IDS];
    const demoPurchases = await prisma.purchase.findMany({
      where: { productId: { in: allDemoProductIds } },
      select: { id: true },
    });
    const demoPurchaseIds = demoPurchases.map((p) => p.id);

    // Check referrals linked to demo purchases
    const demoReferrals = await prisma.referral.findMany({
      where: { purchaseId: { in: demoPurchaseIds } },
      select: { id: true },
    });
    const demoReferralIds = demoReferrals.map((r) => r.id);

    // Check EarningsLedger entries pointing to demo referrals or purchases
    const demoLedgerEntries = await prisma.earningsLedger.findMany({
      where: {
        OR: [
          { referenceId: { in: demoReferralIds } },
          { referenceId: { in: demoPurchaseIds } },
        ],
      },
      select: { id: true },
    });
    const demoLedgerIds = demoLedgerEntries.map((l) => l.id);

    // Check demo categories that have no custom products attached
    const demoCategories = await prisma.category.findMany({
      where: { slug: { in: DEMO_CATEGORY_SLUGS } },
      include: {
        _count: {
          select: {
            ebooks: { where: { id: { notIn: demoEbookIds } } },
            courses: { where: { id: { notIn: demoCourseIds } } },
          },
        },
      },
    });

    const categoriesSafeToDelete = demoCategories
      .filter((cat) => cat._count.ebooks === 0 && cat._count.courses === 0)
      .map((cat) => cat.id);

    console.log("\n📦 DEMO CONTENT INVENTORY IDENTIFIED:");
    console.log(`   - Demo eBooks: ${demoEbooks.length}`);
    console.log(`   - Demo eBook Chapters: ${demoChapters.length}`);
    console.log(`   - Demo Courses: ${demoCourses.length}`);
    console.log(`   - Demo Course Lessons: ${demoLessons.length}`);
    console.log(`   - Demo Coupons: ${demoCoupons.length}`);
    console.log(`   - Synthetic Demo Purchases: ${demoPurchases.length}`);
    console.log(`   - Demo Referrals: ${demoReferrals.length}`);
    console.log(`   - Demo EarningsLedger Entries: ${demoLedgerEntries.length}`);
    console.log(`   - Unreferenced Demo Categories: ${categoriesSafeToDelete.length}`);

    if (!isExecute) {
      console.log("\n✅ Dry run completed successfully.");
      console.log("   Zero database records were modified or deleted.");
      console.log("   To execute live cleanup, set CONFIRM_DEMO_PURGE=true and run with --execute.");
      return;
    }

    // 3. Atomic Live Cleanup Execution
    console.log("\n⏳ Executing atomic transactional deletion...");
    await prisma.$transaction(async (tx) => {
      // Step A: Financial Ledger entries linked to demo referrals/purchases
      if (demoLedgerIds.length > 0) {
        await tx.earningsLedger.deleteMany({ where: { id: { in: demoLedgerIds } } });
      }

      // Step B: Dependent financial records
      if (demoPurchaseIds.length > 0) {
        await tx.refundRecord.deleteMany({ where: { purchaseId: { in: demoPurchaseIds } } });
        await tx.referral.deleteMany({ where: { purchaseId: { in: demoPurchaseIds } } });
        await tx.purchase.deleteMany({ where: { id: { in: demoPurchaseIds } } });
      }

      // Step C: Coupon usages and coupons
      if (demoCouponIds.length > 0) {
        await tx.couponUsage.deleteMany({ where: { couponId: { in: demoCouponIds } } });
        await tx.coupon.deleteMany({ where: { id: { in: demoCouponIds } } });
      }

      // Step D: Lessons & Chapters
      if (demoLessons.length > 0) {
        await tx.lessonProgress.deleteMany({ where: { lessonId: { in: demoLessons.map((l) => l.id) } } });
        await tx.courseLesson.deleteMany({ where: { courseId: { in: demoCourseIds } } });
      }

      if (demoChapters.length > 0) {
        await tx.ebookChapter.deleteMany({ where: { ebookId: { in: demoEbookIds } } });
      }

      // Step E: Primary products
      if (demoCourseIds.length > 0) {
        await tx.course.deleteMany({ where: { id: { in: demoCourseIds } } });
      }

      if (demoEbookIds.length > 0) {
        await tx.ebook.deleteMany({ where: { id: { in: demoEbookIds } } });
      }

      // Step F: Unreferenced starter categories
      if (categoriesSafeToDelete.length > 0) {
        await tx.category.deleteMany({ where: { id: { in: categoriesSafeToDelete } } });
      }
    });

    console.log("🎉 Database demo cleanup successfully executed.");
    console.log("   The content catalogue is now completely blank and ready for client onboarding.");
  } finally {
    await prisma.$disconnect();
  }
}

// Direct execution CLI entrypoint
if (require.main === module) {
  const args = process.argv.slice(2);
  const isExecute = args.includes("--execute");
  runDemoContentCleanup({ dryRun: !isExecute }).catch((err) => {
    console.error("Cleanup error:", err);
    process.exit(1);
  });
}
