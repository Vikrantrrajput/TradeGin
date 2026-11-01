/**
 * TradeGin — Priority 1 Integration Tests: Core PostgreSQL CRUD, Constraints & Relations
 * 
 * Verifies live PostgreSQL database behavior:
 * 1. User creation and unique email constraints (P2002)
 * 2. Category, Course, and Ebook creation with foreign keys
 * 3. CourseLesson creation and foreign-key violation rejection (P2003)
 * 4. PENDING Purchase creation and retrieval
 * 5. PostgreSQL Decimal price precision and exact arithmetic
 * 6. Coupon and CouponUsage relational persistence
 * 7. Transaction atomicity and rollback integrity
 * 
 * SAFETY:
 * - Operates strictly within the isolated TestContext provided by harness.ts.
 * - All synthetic entities are tagged with RUN_ID.
 * - Guaranteed cleanup in finally block.
 * - No external payment gateway or live payment APIs.
 */

import { initTestContext, cleanupTestRun, sanitizeError, TestContext } from "./harness";
import { Decimal } from "@prisma/client/runtime/library";
import { ProductType, PaymentStatus, DiscountType, Role } from "@prisma/client";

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
  console.log(`${icon} Test ${id}: ${name} - ${details}`);
}

export async function runPriority1Tests(): Promise<boolean> {
  let ctx: TestContext | null = null;

  try {
    ctx = await initTestContext();
    const { prisma, runId } = ctx;

    console.log("Starting Priority 1 Test Suite Execution...\n");

    // -------------------------------------------------------------------------
    // TEST 1: User Creation & Unique Email Constraint (P2002)
    // -------------------------------------------------------------------------
    const userEmail1 = `${runId}_user1@integration.tradegin.local`;
    const user1 = await prisma.user.create({
      data: {
        name: "Integration Test User 1",
        email: userEmail1,
        referralCode: `REF_${runId}_1`,
        role: Role.USER,
        passwordHash: "$2a$10$syntheticPasswordHashForIntegrationTesting123456",
      },
    });
    ctx.track.user(user1.id);

    let caughtUniqueViolation = false;
    let duplicateErrorCode = "";
    try {
      await prisma.user.create({
        data: {
          name: "Duplicate Email User",
          email: userEmail1, // Duplicate!
          referralCode: `REF_${runId}_DUP`,
          role: Role.USER,
        },
      });
    } catch (err: any) {
      caughtUniqueViolation = true;
      duplicateErrorCode = err?.code || "";
    }

    recordTest(
      1,
      "User Creation & Unique Email Constraint",
      user1.id.length > 0 && caughtUniqueViolation && duplicateErrorCode === "P2002",
      `User created with ID ${user1.id}; duplicate email correctly threw Prisma code ${duplicateErrorCode}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Category, Course & Ebook CRUD
    // -------------------------------------------------------------------------
    const catSlug = `cat-${runId}`;
    const category = await prisma.category.create({
      data: {
        name: "Test Trading Category",
        slug: catSlug,
        active: true,
      },
    });
    ctx.track.category(category.id);

    const courseSlug = `course-${runId}`;
    const course = await prisma.course.create({
      data: {
        title: "Integration Test Course",
        slug: courseSlug,
        shortDescription: "Short test description",
        description: "Full test description for course",
        price: new Decimal("2999.00"),
        active: true,
        categoryId: category.id,
      },
    });
    ctx.track.course(course.id);

    const ebookSlug = `ebook-${runId}`;
    const ebook = await prisma.ebook.create({
      data: {
        title: "Integration Test Ebook",
        slug: ebookSlug,
        shortDescription: "Short test description for ebook",
        description: "Full test description for ebook",
        price: new Decimal("999.00"),
        whatYouWillLearn: ["Technical Analysis", "Risk Management"],
        active: true,
        categoryId: category.id,
      },
    });
    ctx.track.ebook(ebook.id);

    let duplicateSlugRejected = false;
    try {
      await prisma.course.create({
        data: {
          title: "Duplicate Slug Course",
          slug: courseSlug, // Duplicate slug!
          shortDescription: "Duplicate",
          description: "Duplicate",
          price: new Decimal("1999.00"),
        },
      });
    } catch (err: any) {
      if (err?.code === "P2002") duplicateSlugRejected = true;
    }

    recordTest(
      2,
      "Category, Course & Ebook CRUD with Foreign Keys",
      category.id.length > 0 && course.categoryId === category.id && ebook.categoryId === category.id && duplicateSlugRejected,
      `Category, Course, and Ebook created with foreign keys; duplicate slug rejected by PostgreSQL (P2002)`
    );

    // -------------------------------------------------------------------------
    // TEST 3: CourseLesson & Foreign-Key Validation (P2003)
    // -------------------------------------------------------------------------
    const lesson1 = await prisma.courseLesson.create({
      data: {
        courseId: course.id,
        title: "Lesson 1: Introduction",
        lessonOrder: 1,
        duration: "15:00",
        isFree: true,
      },
    });
    ctx.track.lesson(lesson1.id);

    let invalidFkRejected = false;
    let fkErrorCode = "";
    try {
      await prisma.courseLesson.create({
        data: {
          courseId: "non_existent_course_id_99999",
          title: "Orphaned Lesson",
          lessonOrder: 99,
        },
      });
    } catch (err: any) {
      invalidFkRejected = true;
      fkErrorCode = err?.code || "";
    }

    recordTest(
      3,
      "CourseLesson Foreign-Key Constraint Validation",
      lesson1.courseId === course.id && invalidFkRejected && fkErrorCode === "P2003",
      `Valid lesson created under Course; invalid courseId rejected with PostgreSQL foreign-key error ${fkErrorCode}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: PENDING Purchase Creation & State Integrity
    // -------------------------------------------------------------------------
    const orderId1 = `order_${runId}_1`;
    const purchase = await prisma.purchase.create({
      data: {
        userId: user1.id,
        productId: course.id,
        productType: ProductType.COURSE,
        originalPrice: new Decimal("2999.00"),
        discountAmount: new Decimal("0.00"),
        finalPrice: new Decimal("2999.00"),
        razorpayOrderId: orderId1,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    ctx.track.purchase(purchase.id);

    const retrievedPurchase = await prisma.purchase.findUnique({
      where: { id: purchase.id },
    });

    recordTest(
      4,
      "PENDING Purchase Creation & State Integrity",
      Boolean(retrievedPurchase && retrievedPurchase.paymentStatus === PaymentStatus.PENDING && retrievedPurchase.refundedAmount.equals(new Decimal(0))),
      `Purchase created in PENDING status; refundedAmount initialized to 0.00`
    );

    // -------------------------------------------------------------------------
    // TEST 5: PostgreSQL Decimal Price Storage & Exact Arithmetic
    // -------------------------------------------------------------------------
    const origPrice = new Decimal("2499.75");
    const discAmount = new Decimal("500.25");
    const expectedFinal = new Decimal("1999.50");

    const orderId2 = `order_${runId}_2`;
    const decimalPurchase = await prisma.purchase.create({
      data: {
        userId: user1.id,
        productId: ebook.id,
        productType: ProductType.EBOOK,
        originalPrice: origPrice,
        discountAmount: discAmount,
        finalPrice: expectedFinal,
        razorpayOrderId: orderId2,
        paymentStatus: PaymentStatus.PENDING,
      },
    });
    ctx.track.purchase(decimalPurchase.id);

    const retrievedDecimal = await prisma.purchase.findUniqueOrThrow({
      where: { id: decimalPurchase.id },
    });

    const exactMatch = retrievedDecimal.finalPrice.equals(expectedFinal);
    const sumMatches = retrievedDecimal.finalPrice.plus(retrievedDecimal.discountAmount).equals(retrievedDecimal.originalPrice);

    recordTest(
      5,
      "PostgreSQL Decimal Price Storage & Exact Arithmetic",
      exactMatch && sumMatches,
      `Stored ₹${origPrice.toFixed(2)} - ₹${discAmount.toFixed(2)} = ₹${expectedFinal.toFixed(2)}; PostgreSQL Decimal preserved exact monetary precision without floating-point drift`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Coupon & CouponUsage Relation Persistence
    // -------------------------------------------------------------------------
    const couponCode = `TG_${runId}`;
    const coupon = await prisma.coupon.create({
      data: {
        code: couponCode,
        discountType: DiscountType.FIXED,
        discountValue: new Decimal("500.00"),
        usageLimit: 10,
        usageCount: 1,
        active: true,
      },
    });
    ctx.track.coupon(coupon.id);

    const couponUsage = await prisma.couponUsage.create({
      data: {
        couponId: coupon.id,
        userId: user1.id,
        purchaseId: decimalPurchase.id,
      },
    });
    ctx.track.couponUsage(couponUsage.id);

    const fetchedUsage = await prisma.couponUsage.findUniqueOrThrow({
      where: { id: couponUsage.id },
      include: { coupon: true },
    });

    recordTest(
      6,
      "Coupon & CouponUsage Relation Persistence",
      fetchedUsage.coupon.code === couponCode && fetchedUsage.purchaseId === decimalPurchase.id,
      `CouponUsage persisted and verified; relational join cleanly resolved coupon code ${couponCode}`
    );

    // -------------------------------------------------------------------------
    // TEST 7: Database Constraints & Transaction Rollback Behavior
    // -------------------------------------------------------------------------
    const rollbackEmail = `${runId}_rollback@integration.tradegin.local`;
    let txAborted = false;

    try {
      await prisma.$transaction(async (tx) => {
        // Step A: Insert a user
        await tx.user.create({
          data: {
            name: "Rollback Candidate",
            email: rollbackEmail,
            referralCode: `REF_${runId}_RB`,
          },
        });

        // Step B: Intentional error triggering rollback (invalid foreign key)
        await tx.courseLesson.create({
          data: {
            courseId: "completely_invalid_course_id_for_rollback_test",
            title: "Will Fail",
            lessonOrder: 999,
          },
        });
      });
    } catch {
      txAborted = true;
    }

    // Verify user created inside aborted transaction was NOT persisted
    const orphanedUser = await prisma.user.findUnique({
      where: { email: rollbackEmail },
    });

    recordTest(
      7,
      "Transaction Atomicity & Rollback Integrity",
      txAborted && orphanedUser === null,
      `Transaction failed on foreign-key violation; User created prior to failure was cleanly rolled back (zero orphaned records)`
    );

    // -------------------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------------------
    const allPassed = report.every((r) => r.passed);
    console.log("\n=================================================");
    console.log(`Priority 1 Integration Suite: ${allPassed ? "ALL 7 TESTS PASSED" : "TESTS FAILED"}`);
    console.log("=================================================");
    for (const r of report) {
      console.log(`${r.passed ? "✓" : "✗"} [Test ${r.id}] ${r.name}`);
    }

    return allPassed;
  } catch (err: any) {
    console.error("\nFATAL SUITE ERROR (sanitized):", sanitizeError(err?.message || String(err)));
    return false;
  } finally {
    if (ctx) {
      await cleanupTestRun(ctx);
    }
  }
}

// Allow direct CLI invocation when executed as main module
if (require.main === module) {
  runPriority1Tests()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error("Unhanded execution error:", sanitizeError(err?.message || String(err)));
      process.exit(1);
    });
}

