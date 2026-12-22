-- AlterEnum
ALTER TYPE "ProductType" ADD VALUE IF NOT EXISTS 'STRATEGY';
ALTER TYPE "MediaPurpose" ADD VALUE IF NOT EXISTS 'STRATEGY_COVER';
ALTER TYPE "MediaPurpose" ADD VALUE IF NOT EXISTS 'STRATEGY_PDF';

-- AlterTable
ALTER TABLE "Strategy"
ADD COLUMN "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "coverImage" TEXT,
ADD COLUMN "fileKey" TEXT,
ADD COLUMN "fileName" TEXT,
ADD COLUMN "fileMimeType" TEXT,
ADD COLUMN "fileSizeBytes" INTEGER,
ADD COLUMN "pages" INTEGER,
ADD COLUMN "whatYouWillLearn" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "MediaAsset"
ADD COLUMN "strategyId" TEXT,
ADD COLUMN "binaryData" BYTEA;

-- CreateIndex
CREATE INDEX "MediaAsset_strategyId_idx" ON "MediaAsset"("strategyId");
