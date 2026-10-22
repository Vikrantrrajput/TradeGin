-- Migration: 20261021153000_add_webhook_lease_and_claim_token
-- Description: Add leaseExpiresAt, claimToken, and leaseExpiresAt index to WebhookEvent table for safe crash recovery

ALTER TABLE "WebhookEvent" ADD COLUMN IF NOT EXISTS "leaseExpiresAt" TIMESTAMP(3);
ALTER TABLE "WebhookEvent" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
CREATE INDEX IF NOT EXISTS "WebhookEvent_leaseExpiresAt_idx" ON "WebhookEvent"("leaseExpiresAt");
