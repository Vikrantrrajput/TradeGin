-- Migration: 20261009123000_add_razorpay_fields_and_webhook_events
-- Description: Add dedicated Razorpay fields to Purchase, add PARTIALLY_REFUNDED enum value, and create WebhookEvent table

-- 1. Add PARTIALLY_REFUNDED to PaymentStatus enum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_REFUNDED';

-- 2. Add Razorpay fields to Purchase table
ALTER TABLE "Purchase" ADD COLUMN IF NOT EXISTS "razorpayOrderId" TEXT;
ALTER TABLE "Purchase" ADD COLUMN IF NOT EXISTS "razorpayPaymentId" TEXT;
ALTER TABLE "Purchase" ADD COLUMN IF NOT EXISTS "razorpaySignature" TEXT;
ALTER TABLE "Purchase" ADD COLUMN IF NOT EXISTS "refundedAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- 3. Create unique and lookup indexes on Purchase
CREATE UNIQUE INDEX IF NOT EXISTS "Purchase_razorpayOrderId_key" ON "Purchase"("razorpayOrderId");
CREATE UNIQUE INDEX IF NOT EXISTS "Purchase_razorpayPaymentId_key" ON "Purchase"("razorpayPaymentId");
CREATE INDEX IF NOT EXISTS "Purchase_razorpayOrderId_idx" ON "Purchase"("razorpayOrderId");
CREATE INDEX IF NOT EXISTS "Purchase_razorpayPaymentId_idx" ON "Purchase"("razorpayPaymentId");

-- 4. Create WebhookProvider and WebhookEventStatus enums if they do not exist
DO $$ BEGIN
    CREATE TYPE "WebhookProvider" AS ENUM ('RAZORPAY', 'STRIPE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "WebhookEventStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'IGNORED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 5. Create WebhookEvent table for durable idempotency
CREATE TABLE IF NOT EXISTS "WebhookEvent" (
    "id" TEXT NOT NULL,
    "provider" "WebhookProvider" NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "status" "WebhookEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "error" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- 6. Create WebhookEvent indexes
CREATE UNIQUE INDEX IF NOT EXISTS "WebhookEvent_provider_eventId_key" ON "WebhookEvent"("provider", "eventId");
CREATE INDEX IF NOT EXISTS "WebhookEvent_provider_eventType_idx" ON "WebhookEvent"("provider", "eventType");
CREATE INDEX IF NOT EXISTS "WebhookEvent_status_idx" ON "WebhookEvent"("status");
CREATE INDEX IF NOT EXISTS "WebhookEvent_createdAt_idx" ON "WebhookEvent"("createdAt");

-- 7. Safe Non-Destructive Backfill for legacy records stored in Stripe columns
UPDATE "Purchase"
SET "razorpayOrderId" = "stripePaymentId"
WHERE "stripePaymentId" LIKE 'order_%' AND "razorpayOrderId" IS NULL;

UPDATE "Purchase"
SET "razorpayOrderId" = "stripeSessionId"
WHERE "stripeSessionId" LIKE 'order_%' AND "razorpayOrderId" IS NULL;
