-- AlterTable Coupon
ALTER TABLE "Coupon" ADD COLUMN "startsAt" TIMESTAMP(3),
ADD COLUMN "maxDiscountAmount" DECIMAL(10,2),
ADD COLUMN "perUserLimit" INTEGER NOT NULL DEFAULT 1;

-- AlterTable Referral
ALTER TABLE "Referral" ADD COLUMN "commissionRate" DECIMAL(10,2),
ADD COLUMN "commissionableAmount" DECIMAL(10,2);

-- CreateTable Strategy
CREATE TABLE "Strategy" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Intraday Index',
    "timeframe" TEXT NOT NULL DEFAULT '5m / 15m',
    "winRate" TEXT NOT NULL DEFAULT '70%',
    "riskReward" TEXT NOT NULL DEFAULT '1:2',
    "market" TEXT NOT NULL DEFAULT 'Nifty & Bank Nifty',
    "description" TEXT NOT NULL,
    "rules" TEXT[],
    "indicatorBadge" TEXT DEFAULT 'Pure Price Action',
    "difficulty" TEXT NOT NULL DEFAULT 'Intermediate',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Strategy_pkey" PRIMARY KEY ("id")
);

-- CreateTable Article
CREATE TABLE "Article" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Market Analysis',
    "content" TEXT NOT NULL,
    "excerpt" TEXT,
    "author" TEXT NOT NULL DEFAULT 'TradeGin Research Desk',
    "readTime" TEXT NOT NULL DEFAULT '5 min read',
    "coverImage" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Article_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Strategy_slug_key" ON "Strategy"("slug");
CREATE INDEX "Strategy_slug_idx" ON "Strategy"("slug");
CREATE INDEX "Strategy_active_idx" ON "Strategy"("active");
CREATE INDEX "Strategy_featured_idx" ON "Strategy"("featured");

-- CreateIndex
CREATE UNIQUE INDEX "Article_slug_key" ON "Article"("slug");
CREATE INDEX "Article_slug_idx" ON "Article"("slug");
CREATE INDEX "Article_active_idx" ON "Article"("active");
CREATE INDEX "Article_featured_idx" ON "Article"("featured");

