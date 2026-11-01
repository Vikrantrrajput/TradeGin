-- ============================================================
-- TradeGin V2 — Phase 1 Hardened Demo Content Cleanup Script (SQL)
-- ============================================================
-- Target Database: PostgreSQL / Neon
-- Purpose: Remove demo catalogue items while preserving ADMIN users,
--          PlatformSettings, and maintaining strict double-entry
--          ledger integrity without orphaned financial records.
-- ============================================================

BEGIN;

-- 1. Safety Guard: Require explicit session variable to prevent accidental execution on production/unintended databases
DO $$
BEGIN
  IF current_setting('tradegin.allow_demo_cleanup', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'SAFETY HALT: Demo content cleanup is blocked by default. You must explicitly set "SET tradegin.allow_demo_cleanup = ''true'';" before running this script to confirm intent.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "role" = 'ADMIN') THEN
    RAISE EXCEPTION 'Safety halt: No administrator account exists. Aborting cleanup to prevent unmanaged database state.';
  END IF;
END $$;

-- 2. Financial Ledger Integrity:
-- Clean up any EarningsLedger records associated with demo referrals or demo purchases
-- BEFORE deleting the referrals/purchases, to prevent orphaned wallet credit balances.
DELETE FROM "EarningsLedger"
WHERE "referenceId" IN (
  SELECT "id" FROM "Referral"
  WHERE "purchaseId" IN (
    SELECT "id" FROM "Purchase"
    WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
  )
)
OR "referenceId" IN (
  SELECT "id" FROM "Purchase"
  WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
);

-- 3. Dependent Child Financial Records
-- A. Delete RefundRecords linked to synthetic demo purchases
DELETE FROM "RefundRecord"
WHERE "purchaseId" IN (
  SELECT "id" FROM "Purchase"
  WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
);

-- B. Delete Referrals linked to synthetic demo purchases (must precede Purchase deletion due to ON DELETE RESTRICT)
DELETE FROM "Referral"
WHERE "purchaseId" IN (
  SELECT "id" FROM "Purchase"
  WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
);

-- C. Delete CouponUsage records linked to demo coupons (must precede Coupon deletion due to ON DELETE RESTRICT)
DELETE FROM "CouponUsage"
WHERE "couponId" IN (
  SELECT "id" FROM "Coupon"
  WHERE "code" IN ('TRADE100', 'TRADE200', 'FESTIVE25')
)
OR "purchaseId" IN (
  SELECT "id" FROM "Purchase"
  WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
);

-- D. Delete Synthetic Demo Purchases
DELETE FROM "Purchase"
WHERE "productId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic', 'cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic');

-- E. Delete Demo Coupons
DELETE FROM "Coupon"
WHERE "code" IN ('TRADE100', 'TRADE200', 'FESTIVE25');

-- 4. Course and eBook Relational Structures
-- A. Delete LessonProgress for demo course lessons
DELETE FROM "LessonProgress"
WHERE "lessonId" IN (
  SELECT "id" FROM "CourseLesson"
  WHERE "courseId" IN ('cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
);

-- B. Delete CourseLessons for demo courses
DELETE FROM "CourseLesson"
WHERE "courseId" IN ('cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic');

-- C. Delete EbookChapters for demo ebooks
DELETE FROM "EbookChapter"
WHERE "ebookId" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic');

-- 5. Delete Primary Demo Products
DELETE FROM "Course"
WHERE "id" IN ('cs-1', 'cs-2', 'cs-3', 'cs-4', 'cs-generic')
   OR "slug" IN ('complete-stock-market-masterclass', 'bank-nifty-options-playbook', 'institutional-order-flow', 'systematic-trading-beginners');

DELETE FROM "Ebook"
WHERE "id" IN ('eb-1', 'eb-2', 'eb-3', 'eb-4', 'eb-5', 'eb-6', 'eb-generic')
   OR "slug" IN ('mastering-price-action-trading', 'options-greeks-strategies', 'risk-management-mindset', 'technical-indicators-decoded', 'swing-trading-strategies-equities', 'candlestick-patterns-encyclopedia');

-- 6. Delete Starter Demo Categories ONLY if zero custom products reference them
DELETE FROM "Category"
WHERE "slug" IN ('price-action', 'options-trading', 'technical-analysis', 'psychology')
  AND NOT EXISTS (SELECT 1 FROM "Ebook" WHERE "Ebook"."categoryId" = "Category"."id")
  AND NOT EXISTS (SELECT 1 FROM "Course" WHERE "Course"."categoryId" = "Category"."id");

COMMIT;
