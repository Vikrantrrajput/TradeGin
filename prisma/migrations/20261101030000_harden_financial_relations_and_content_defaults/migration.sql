-- Migration: 20261101030000_harden_financial_relations_and_content_defaults
-- Description:
-- 1. Restrict delete behavior on RefundRecord (financial records cannot be cascade-deleted).
-- 2. Add foreign keys and unique constraint on CouponUsage (Purchase-to-CouponUsage 1-to-1, User relation).
-- 3. Remove misleading default claims (winRate, riskReward, etc.) from Strategy.
-- 4. Remove unapproved author defaults from Article.

-- 1. RefundRecord: Replace ON DELETE CASCADE with ON DELETE RESTRICT
ALTER TABLE "RefundRecord" DROP CONSTRAINT IF EXISTS "RefundRecord_purchaseId_fkey";
ALTER TABLE "RefundRecord" ADD CONSTRAINT "RefundRecord_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. CouponUsage: Uniqueness and Foreign Key Constraints
CREATE UNIQUE INDEX IF NOT EXISTS "CouponUsage_purchaseId_key" ON "CouponUsage"("purchaseId");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponUsage_userId_fkey') THEN
        ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponUsage_purchaseId_fkey') THEN
        ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- 3. Strategy: Remove misleading default performance claims
ALTER TABLE "Strategy" ALTER COLUMN "category" DROP DEFAULT;
ALTER TABLE "Strategy" ALTER COLUMN "timeframe" DROP DEFAULT;
ALTER TABLE "Strategy" ALTER COLUMN "timeframe" DROP NOT NULL;
ALTER TABLE "Strategy" ALTER COLUMN "winRate" DROP DEFAULT;
ALTER TABLE "Strategy" ALTER COLUMN "winRate" DROP NOT NULL;
ALTER TABLE "Strategy" ALTER COLUMN "riskReward" DROP DEFAULT;
ALTER TABLE "Strategy" ALTER COLUMN "riskReward" DROP NOT NULL;
ALTER TABLE "Strategy" ALTER COLUMN "market" DROP DEFAULT;
ALTER TABLE "Strategy" ALTER COLUMN "market" DROP NOT NULL;
ALTER TABLE "Strategy" ALTER COLUMN "indicatorBadge" DROP DEFAULT;

-- 4. Article: Remove fictional author and readTime defaults
ALTER TABLE "Article" ALTER COLUMN "author" DROP DEFAULT;
ALTER TABLE "Article" ALTER COLUMN "readTime" DROP DEFAULT;

