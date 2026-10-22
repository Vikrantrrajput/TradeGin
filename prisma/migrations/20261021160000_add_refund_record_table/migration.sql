-- Migration: 20261021160000_add_refund_record_table
-- Description: Create RefundRecord table with unique razorpayRefundId for idempotent refund processing

CREATE TABLE IF NOT EXISTS "RefundRecord" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "razorpayRefundId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefundRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RefundRecord_razorpayRefundId_key" ON "RefundRecord"("razorpayRefundId");
CREATE INDEX IF NOT EXISTS "RefundRecord_purchaseId_idx" ON "RefundRecord"("purchaseId");
CREATE INDEX IF NOT EXISTS "RefundRecord_razorpayRefundId_idx" ON "RefundRecord"("razorpayRefundId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RefundRecord_purchaseId_fkey'
    ) THEN
        ALTER TABLE "RefundRecord" ADD CONSTRAINT "RefundRecord_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
