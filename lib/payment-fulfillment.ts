import { prisma } from "@/lib/db";
import crypto from "crypto";
import { Decimal } from "@prisma/client/runtime/library";
import { NotificationType, PaymentStatus, WebhookProvider, WebhookEventStatus } from "@prisma/client";
import {
  processReferralReward,
  reverseReferralReward,
  reconcileReferralForPurchase,
} from "@/lib/services";
import { razorpay, isRazorpayConfigured } from "@/lib/razorpay";
import {
  getDevPurchaseByOrderId,
  updateDevPurchase,
  createDevPurchase,
  getDevPurchases,
} from "@/lib/dev-store";

export interface FulfillPaymentResult {
  success: boolean;
  idempotent?: boolean;
  purchaseId?: string;
  redirectUrl?: string;
  error?: string;
  statusCode?: number;
}

export interface FulfillRazorpayParams {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  expectedUserId?: string;
  expectedAmountPaise?: number;
  currency?: string;
  source: "CLIENT_VERIFY" | "WEBHOOK";
}

export interface HandleRazorpayRefundParams {
  razorpayPaymentId: string;
  refundId: string;
  refundAmountPaise: number;
  totalAmountPaise?: number;
}

export interface HandleRazorpayPaymentFailedParams {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  errorCode?: string;
  errorDescription?: string;
}

export interface HandleRazorpayDisputeParams {
  disputeId: string;
  razorpayPaymentId: string;
  amountPaise?: number;
  status: string;
  reasonCode?: string;
}

export const WEBHOOK_LEASE_DURATION_MS = 2 * 60 * 1000; // 2 minutes

export interface CheckWebhookEventResult {
  shouldProcess: boolean;
  eventRecordId?: string;
  claimToken?: string;
  isDuplicate?: boolean;
  isRetryable?: boolean;
  error?: string;
}

/**
 * Shared atomic payment fulfillment service.
 * Used by both client verify route and webhook handler to guarantee durable idempotency
 * and prevent race conditions or duplicate referral rewards.
 */
export async function fulfillRazorpayPayment(
  params: FulfillRazorpayParams
): Promise<FulfillPaymentResult> {
  const {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    expectedUserId,
    expectedAmountPaise,
    currency,
    source,
  } = params;

  if (!razorpayOrderId || !razorpayPaymentId) {
    return {
      success: false,
      error: "Missing required order or payment identifiers",
      statusCode: 400,
    };
  }

  if (currency && currency.toUpperCase() !== "INR") {
    return {
      success: false,
      error: `Invalid currency: expected INR, received ${currency}`,
      statusCode: 400,
    };
  }

  // 1. Locate existing Purchase record in PostgreSQL or Dev Store
  let purchase: any = null;
  let isDbRecord = false;
  let dbErrorOccurred = false;

  try {
    purchase = await prisma.purchase.findFirst({
      where: {
        OR: [
          { razorpayOrderId },
          { stripePaymentId: razorpayOrderId },
          { stripeSessionId: razorpayOrderId },
          { id: razorpayOrderId },
        ],
      },
    });
    if (purchase) isDbRecord = true;
  } catch (dbErr) {
    dbErrorOccurred = true;
    console.warn("DB lookup in payment fulfillment encountered issue:", dbErr);
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (dbErrorOccurred && (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test"))) {
    return {
      success: false,
      error: "Persistent database unavailable for payment fulfillment. Operation failed closed.",
      statusCode: 503,
    };
  }

  if (!purchase) {
    purchase = getDevPurchaseByOrderId(razorpayOrderId);
  }

  // If not found:
  if (!purchase) {
    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction || source === "WEBHOOK") {
      return {
        success: false,
        error: "Order record not found or expired",
        statusCode: 404,
      };
    }

    // Local dev sandbox fallback for offline mock tests only
    purchase = createDevPurchase({
      userId: expectedUserId || "dev-fallback-user",
      productId: razorpayOrderId,
      productType: "COURSE",
      originalPrice: 499,
      discountAmount: 0,
      finalPrice: 499,
      paymentStatus: "PENDING",
      razorpayOrderId,
      razorpayPaymentId,
      stripePaymentId: razorpayPaymentId,
      stripeSessionId: razorpayOrderId,
    });
  }

  // 2. Validate Ownership & Amount Integrity
  if (expectedUserId && purchase.userId !== expectedUserId) {
    return {
      success: false,
      error: "Unauthorized: Order does not belong to the authenticated user",
      statusCode: 403,
    };
  }

  if (expectedAmountPaise !== undefined) {
    const purchaseAmountPaise = Math.round(Number(purchase.finalPrice) * 100);
    if (purchaseAmountPaise !== expectedAmountPaise) {
      console.error("Payment amount mismatch in fulfillment:", {
        expected: expectedAmountPaise,
        actual: purchaseAmountPaise,
        purchaseId: purchase.id,
      });
      return {
        success: false,
        error: "Amount mismatch between payment gateway and order record",
        statusCode: 400,
      };
    }
  }

  // 3. Idempotency Check: If already marked PAID, reconcile any pending referral accounting and return success
  if (purchase.paymentStatus === "PAID") {
    if (isDbRecord) {
      try {
        await reconcileReferralForPurchase(purchase.id);
      } catch (reconcileErr) {
        console.error("Non-fatal referral reconciliation error on idempotent fulfillment:", {
          purchaseId: purchase.id,
          error: reconcileErr,
        });
      }
    }
    return {
      success: true,
      idempotent: true,
      purchaseId: purchase.id,
      redirectUrl: `/dashboard/library?purchased=true&id=${purchase.id}`,
    };
  }

  // 4. Atomic PostgreSQL State Transition
  if (isDbRecord) {
    try {
      const transactionResult = await prisma.$transaction(async (tx) => {
        // Atomic conditional update to guard against concurrent race conditions
        // Allow transition from PENDING or FAILED (e.g. late capture or customer retry after payment.failed)
        const updateResult = await tx.purchase.updateMany({
          where: {
            id: purchase.id,
            paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
          },
          data: {
            paymentStatus: PaymentStatus.PAID,
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature: razorpaySignature || undefined,
            stripePaymentId: razorpayPaymentId,
          },
        });

        // If updated rows is 0: check whether another concurrent request completed it or unexpected state
        if (updateResult.count === 0) {
          const freshPurchase = await tx.purchase.findUnique({
            where: { id: purchase.id },
          });

          if (freshPurchase?.paymentStatus === PaymentStatus.PAID) {
            return { alreadyCompleted: true, purchase: freshPurchase };
          }

          // Unexpected purchase state (e.g. REFUNDED, PARTIALLY_REFUNDED, or non-existent)
          throw new Error(
            `Purchase ${purchase.id} in unexpected state '${freshPurchase?.paymentStatus}' cannot be transitioned to PAID`
          );
        }

        const freshPurchase = await tx.purchase.findUniqueOrThrow({
          where: { id: purchase.id },
        });

        // Record coupon usage and atomically increment usage quota within limits
        if (freshPurchase.couponCode) {
          const appliedCoupon = await tx.coupon.findUnique({
            where: { code: freshPurchase.couponCode },
          });
          if (appliedCoupon) {
            const existingUsage = await tx.couponUsage.findFirst({
              where: { purchaseId: freshPurchase.id },
            });
            if (!existingUsage) {
              const userUsageCount = await tx.couponUsage.count({
                where: {
                  couponId: appliedCoupon.id,
                  userId: freshPurchase.userId,
                },
              });
              const perUserAllowed = userUsageCount < (appliedCoupon.perUserLimit || 1);
              const claimedQuota = perUserAllowed
                ? await tx.coupon.updateMany({
                    where: {
                      id: appliedCoupon.id,
                      usageCount: { lt: appliedCoupon.usageLimit },
                    },
                    data: {
                      usageCount: { increment: 1 },
                    },
                  })
                : { count: 0 };

              if (perUserAllowed && claimedQuota.count === 1) {
                await tx.couponUsage.create({
                  data: {
                    couponId: appliedCoupon.id,
                    userId: freshPurchase.userId,
                    purchaseId: freshPurchase.id,
                  },
                });
              } else {
                await tx.auditLog.create({
                  data: {
                    userId: freshPurchase.userId,
                    action: "COUPON_QUOTA_EXCEEDED_ON_CAPTURE",
                    entityType: "Purchase",
                    entityId: freshPurchase.id,
                    metadata: JSON.stringify({
                      couponCode: appliedCoupon.code,
                      perUserAllowed,
                      claimedCount: claimedQuota.count,
                    }),
                  },
                });
              }
            }
          }
        }

        // Record in-app notification inside the transaction
        await tx.notification.create({
          data: {
            userId: freshPurchase.userId,
            title: "Purchase Successful! 🎉",
            message: `Your payment of ₹${freshPurchase.finalPrice} has been confirmed. Your material is ready in your Library.`,
            type: NotificationType.PURCHASE,
          },
        });

        return { alreadyCompleted: false, purchase: freshPurchase };
      }, {
        maxWait: 5000,
        timeout: 15000,
      });

      // Decoupled secondary accounting: Process referral reward outside the critical customer fulfillment transaction.
      // This guarantees that referral calculation cannot roll back or block the customer's paid purchase and content entitlement.
      // If referral processing fails transiently, record a durable AuditLog marker so retries or reconciliation can heal it idempotently.
      if (!transactionResult.alreadyCompleted) {
        try {
          await processReferralReward(
            transactionResult.purchase.userId,
            transactionResult.purchase.id,
            transactionResult.purchase.productType,
            Number(transactionResult.purchase.finalPrice)
          );
        } catch (refErr: any) {
          console.error("Non-fatal referral processing error during payment fulfillment:", {
            purchaseId: transactionResult.purchase.id,
            error: refErr?.message || refErr,
          });
          await prisma.auditLog
            .create({
              data: {
                userId: transactionResult.purchase.userId,
                action: "REFERRAL_REWARD_PENDING_RETRY",
                entityType: "Purchase",
                entityId: transactionResult.purchase.id,
                metadata: JSON.stringify({
                  error: String(refErr?.message || refErr).slice(0, 500),
                }),
              },
            })
            .catch(() => {});
        }
      } else {
        try {
          await reconcileReferralForPurchase(transactionResult.purchase.id);
        } catch (reconcileErr) {
          console.error("Non-fatal referral reconciliation error after concurrent fulfillment:", {
            purchaseId: transactionResult.purchase.id,
            error: reconcileErr,
          });
        }
      }

      let successRedirect = `/dashboard/library?purchased=true&id=${purchase.id}`;
      if (purchase.productType === "STRATEGY") {
        successRedirect = `/dashboard/library?tab=strategies&purchased=true&id=${purchase.id}`;
      }

      return {
        success: true,
        idempotent: transactionResult.alreadyCompleted,
        purchaseId: purchase.id,
        redirectUrl: successRedirect,
      };
    } catch (txErr: any) {
      console.error("Database transaction error during payment fulfillment:", txErr);
      return {
        success: false,
        error: txErr?.message || "Failed to finalize payment fulfillment",
        statusCode: 500,
      };
    }
  } else {
    // Dev-store fallback: Strictly prohibited in production or for real payment gateway orders
    if (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test")) {
      return {
        success: false,
        error: "Persistent database required for payment fulfillment. In-memory fulfillment rejected.",
        statusCode: 503,
      };
    }

    // Dev-store atomic update fallback
    const devCurrent = getDevPurchaseByOrderId(razorpayOrderId) || purchase;
    if (devCurrent.paymentStatus === "PAID") {
      return {
        success: true,
        idempotent: true,
        purchaseId: purchase.id,
        redirectUrl: `/dashboard/library?purchased=true&id=${purchase.id}`,
      };
    }

    if (devCurrent.paymentStatus === "PENDING" || devCurrent.paymentStatus === "FAILED") {
      updateDevPurchase(purchase.id, {
        paymentStatus: "PAID",
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature: razorpaySignature || undefined,
        stripePaymentId: razorpayPaymentId,
      });

      try {
        await processReferralReward(
          purchase.userId,
          purchase.id,
          purchase.productType,
          Number(purchase.finalPrice)
        );
      } catch {}

      return {
        success: true,
        idempotent: false,
        purchaseId: purchase.id,
        redirectUrl: `/dashboard/library?purchased=true&id=${purchase.id}`,
      };
    }

    return {
      success: false,
      error: `Purchase in unexpected state '${devCurrent.paymentStatus}' cannot be transitioned to PAID`,
      statusCode: 400,
    };
  }
}

/**
 * Handle partial and full refunds safely and idempotently.
 * - Enforces stable refundId deduplication via RefundRecord table.
 * - Prevents double accumulation on retried deliveries of the same refund.
 * - Uses atomic database increment to prevent lost updates across concurrent refunds.
 * - Only full refunds (totalRefunded >= finalPrice) transition to REFUNDED and reverse commissions.
 * - Rejects missing or invalid refundId/amount with explicit error outcome.
 */
export async function handleRazorpayRefund(
  params: HandleRazorpayRefundParams
): Promise<{ success: boolean; error?: string; idempotent?: boolean; statusCode?: number }> {
  const { razorpayPaymentId, refundId, refundAmountPaise } = params;

  // 1. Strict Parameter Validation
  if (!refundId || typeof refundId !== "string" || !refundId.startsWith("rfnd_")) {
    return {
      success: false,
      error: "Missing or invalid Razorpay refund ID (must be non-empty string starting with 'rfnd_')",
      statusCode: 400,
    };
  }

  if (!razorpayPaymentId || typeof razorpayPaymentId !== "string") {
    return {
      success: false,
      error: "Missing or invalid Razorpay payment ID for refund",
      statusCode: 400,
    };
  }

  if (
    typeof refundAmountPaise !== "number" ||
    refundAmountPaise <= 0 ||
    !Number.isFinite(refundAmountPaise)
  ) {
    return {
      success: false,
      error: "Invalid refund amount (must be positive number of paise)",
      statusCode: 400,
    };
  }

  // 2. Locate associated Purchase
  let purchase: any = null;
  let isDbRecord = false;
  let dbErrorOccurred = false;

  try {
    purchase = await prisma.purchase.findFirst({
      where: {
        OR: [
          { razorpayPaymentId },
          { stripePaymentId: razorpayPaymentId },
        ],
      },
    });
    if (purchase) isDbRecord = true;
  } catch (err) {
    dbErrorOccurred = true;
    console.warn("DB error looking up purchase for refund:", err);
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (dbErrorOccurred && (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test"))) {
    return {
      success: false,
      error: "Persistent database unavailable for refund verification. Operation failed closed.",
      statusCode: 503,
    };
  }

  // Fallback: If not found by payment ID in DB directly, resolve order via Razorpay API if configured
  if (!purchase && isRazorpayConfigured) {
    try {
      const paymentInfo = await razorpay.payments.fetch(razorpayPaymentId);
      if (paymentInfo?.order_id) {
        purchase = await prisma.purchase.findFirst({
          where: { razorpayOrderId: paymentInfo.order_id },
        });
        if (purchase) isDbRecord = true;
      }
    } catch {
      // Best-effort gateway resolution failed, proceed to dev store check
    }
  }

  if (!purchase) {
    const devPurchases = getDevPurchases();
    purchase = devPurchases.find(
      (p) => p.razorpayPaymentId === razorpayPaymentId || p.stripePaymentId === razorpayPaymentId
    );
  }

  if (!purchase) {
    return { success: false, error: "Associated purchase for refund not found", statusCode: 404 };
  }

  const refundAmountDecimal = new Decimal(refundAmountPaise).dividedBy(100);

  // 3. PostgreSQL Durable Transaction with Deduplication & Atomic Increment
  if (isDbRecord) {
    try {
      const txResult = await prisma.$transaction(async (tx) => {
        // Concurrency lock: Acquire row-level pessimistic lock on the Purchase record
        // to serialize concurrent refund attempts for this purchase and eliminate stale reads.
        await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${purchase.id} FOR UPDATE`;

        const freshPurchase = await tx.purchase.findUniqueOrThrow({
          where: { id: purchase.id },
        });

        // Step A: Check if this specific refund ID was ALREADY recorded in RefundRecord (idempotent duplicate)
        const existingRefund = await tx.refundRecord.findUnique({
          where: { razorpayRefundId: refundId },
        });

        if (existingRefund) {
          // This refund ID was already recorded and applied! Idempotent no-op.
          return { idempotent: true };
        }

        // Step B: Calculate remaining refundable balance using exact Decimal arithmetic
        const currentRefundedDecimal = new Decimal(freshPurchase.refundedAmount || 0);
        const finalPriceDecimal = new Decimal(freshPurchase.finalPrice);
        const remainingRefundableDecimal = finalPriceDecimal.minus(currentRefundedDecimal);

        // Step C: Reject any refund exceeding the remaining balance (no silent capping)
        if (
          freshPurchase.paymentStatus === PaymentStatus.REFUNDED ||
          refundAmountDecimal.greaterThan(remainingRefundableDecimal)
        ) {
          const overRefundErr: any = new Error(
            `OVER_REFUND_REJECTED: Refund amount ₹${refundAmountDecimal.toFixed(2)} exceeds remaining refundable balance ₹${remainingRefundableDecimal.greaterThan(0) ? remainingRefundableDecimal.toFixed(2) : "0.00"} (total price: ₹${finalPriceDecimal.toFixed(2)}, already refunded: ₹${currentRefundedDecimal.toFixed(2)})`
          );
          overRefundErr.code = "OVER_REFUND_REJECTED";
          overRefundErr.statusCode = 400;
          throw overRefundErr;
        }

        // Step D: Record the new RefundRecord (unique constraint prevents concurrent double-insert)
        await tx.refundRecord.create({
          data: {
            purchaseId: purchase.id,
            razorpayRefundId: refundId,
            amount: refundAmountDecimal,
            status: "processed",
          },
        });

        // Step E: Update purchase's refundedAmount and paymentStatus atomically
        const nextRefundedDecimal = currentRefundedDecimal.plus(refundAmountDecimal);
        const isFullRefund = nextRefundedDecimal.greaterThanOrEqualTo(finalPriceDecimal);

        await tx.purchase.update({
          where: { id: purchase.id },
          data: {
            refundedAmount: nextRefundedDecimal,
            ...(isFullRefund
              ? {
                  paymentStatus: PaymentStatus.REFUNDED,
                  refundedAt: new Date(),
                }
              : {
                  paymentStatus: PaymentStatus.PARTIALLY_REFUNDED,
                }),
          },
        });

        if (isFullRefund) {
          // Reverse referral commission upon full refund (idempotent inside reverseReferralReward)
          await reverseReferralReward(purchase.id, tx);

          // Restore coupon quota on full refund if coupon was used
          if (freshPurchase.couponCode) {
            const appliedCoupon = await tx.coupon.findUnique({
              where: { code: freshPurchase.couponCode },
            });
            if (appliedCoupon) {
              const usageDeleted = await tx.couponUsage.deleteMany({
                where: { purchaseId: purchase.id },
              });
              if (usageDeleted.count > 0 && appliedCoupon.usageCount > 0) {
                await tx.coupon.update({
                  where: { id: appliedCoupon.id },
                  data: {
                    usageCount: { decrement: usageDeleted.count },
                  },
                });
              }
            }
          }

          // User notification for full refund
          await tx.notification.create({
            data: {
              userId: purchase.userId,
              title: "Purchase Refunded ℹ️",
              message: `Your payment of ₹${finalPriceDecimal.toFixed(2)} has been fully refunded (Refund ID: ${refundId}).`,
              type: NotificationType.PURCHASE,
            },
          });
        } else {
          // User notification for partial refund (commissions NOT clawed back on partial refunds)
          await tx.notification.create({
            data: {
              userId: purchase.userId,
              title: "Partial Refund Processed ℹ️",
              message: `A partial refund of ₹${refundAmountDecimal.toFixed(2)} has been processed for your order (Refund ID: ${refundId}). Total refunded: ₹${nextRefundedDecimal.toFixed(2)}.`,
              type: NotificationType.PURCHASE,
            },
          });
        }

        return { idempotent: false, isFullRefund, totalRefunded: nextRefundedDecimal.toString() };
      });

      return { success: true, idempotent: txResult.idempotent };
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        // Unique constraint violation on razorpayRefundId from concurrent worker
        return { success: true, idempotent: true };
      }
      if (txErr?.code === "OVER_REFUND_REJECTED") {
        return {
          success: false,
          error: txErr.message,
          statusCode: 400,
        };
      }
      console.error("Database transaction error during refund handling:", txErr);
      return {
        success: false,
        error: txErr?.message || "Failed to process refund in database",
        statusCode: 500,
      };
    }
  } else {
    // Dev-store fallback: Strictly prohibited in production or for real payment gateway refunds
    if (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test")) {
      return {
        success: false,
        error: "Persistent database required for refund processing. In-memory refund rejected.",
        statusCode: 503,
      };
    }

    // Dev-store fallback with refundIds deduplication & over-refund protection
    const devPurchase = getDevPurchaseByOrderId(purchase.razorpayOrderId) || purchase;

    const currentRefundIds: string[] = devPurchase.refundIds || [];
    if (currentRefundIds.includes(refundId)) {
      return { success: true, idempotent: true };
    }

    const currentRefundedDecimal = new Decimal(devPurchase.refundedAmount || 0);
    const finalPriceDecimal = new Decimal(devPurchase.finalPrice);
    const remainingRefundableDecimal = finalPriceDecimal.minus(currentRefundedDecimal);

    if (
      devPurchase.paymentStatus === "REFUNDED" ||
      refundAmountDecimal.greaterThan(remainingRefundableDecimal)
    ) {
      return {
        success: false,
        error: `OVER_REFUND_REJECTED: Refund amount ₹${refundAmountDecimal.toFixed(2)} exceeds remaining refundable balance ₹${remainingRefundableDecimal.greaterThan(0) ? remainingRefundableDecimal.toFixed(2) : "0.00"} (total price: ₹${finalPriceDecimal.toFixed(2)}, already refunded: ₹${currentRefundedDecimal.toFixed(2)})`,
        statusCode: 400,
      };
    }

    const nextRefundedDecimal = currentRefundedDecimal.plus(refundAmountDecimal);
    const isFullRefund = nextRefundedDecimal.greaterThanOrEqualTo(finalPriceDecimal);

    updateDevPurchase(purchase.id, {
      paymentStatus: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
      refundedAmount: nextRefundedDecimal.toNumber(),
      refundIds: [...currentRefundIds, refundId],
      ...(isFullRefund ? { refundedAt: new Date().toISOString() } : {}),
    });

    if (isFullRefund) {
      try {
        await reverseReferralReward(purchase.id);
      } catch {}
    }

    return { success: true, idempotent: false };
  }
}

/**
 * Handles Razorpay dispute/chargeback webhook events safely and idempotently.
 * - payment.dispute.created / action_required / under_review: writes an idempotent AuditLog record.
 * - payment.dispute.lost (or closed with status=lost): revokes Purchase entitlement (REFUNDED),
 *   records a unique dispute RefundRecord, restores coupon quota, and reverses referrer commission.
 * - payment.dispute.won: records an AuditLog confirmation.
 */
export async function handleRazorpayDispute(
  params: HandleRazorpayDisputeParams
): Promise<{ success: boolean; idempotent?: boolean; statusCode?: number; error?: string }> {
  const { disputeId, razorpayPaymentId, amountPaise, status, reasonCode } = params;

  if (!disputeId || !razorpayPaymentId) {
    return {
      success: false,
      error: "Missing dispute ID or payment ID for dispute processing",
      statusCode: 400,
    };
  }

  let purchase: Awaited<ReturnType<typeof prisma.purchase.findFirst>> = null;
  let isDbRecord = false;
  let dbErrorOccurred = false;

  try {
    purchase = await prisma.purchase.findFirst({
      where: {
        OR: [{ razorpayPaymentId }, { stripePaymentId: razorpayPaymentId }],
      },
    });
    if (purchase) isDbRecord = true;
  } catch (err) {
    dbErrorOccurred = true;
    console.warn("DB error looking up purchase for dispute:", err);
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (dbErrorOccurred && (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test"))) {
    return {
      success: false,
      error: "Persistent database unavailable for dispute processing. Operation failed closed.",
      statusCode: 503,
    };
  }

  if (!purchase && isRazorpayConfigured) {
    try {
      const paymentInfo = await razorpay.payments.fetch(razorpayPaymentId);
      if (paymentInfo?.order_id) {
        purchase = await prisma.purchase.findFirst({
          where: { razorpayOrderId: paymentInfo.order_id },
        });
        if (purchase) isDbRecord = true;
      }
    } catch {
      // Best-effort gateway lookup failed
    }
  }

  if (!purchase || !isDbRecord) {
    return {
      success: false,
      error: "Associated purchase for dispute not found",
      statusCode: 404,
    };
  }

  const normalizedStatus = String(status || "").toLowerCase();

  if (normalizedStatus === "lost") {
    const disputeRefundKey = `dispute_${disputeId}`;
    try {
      const txResult = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${purchase.id} FOR UPDATE`;

        const freshPurchase = await tx.purchase.findUniqueOrThrow({
          where: { id: purchase.id },
        });

        const existingRefund = await tx.refundRecord.findUnique({
          where: { razorpayRefundId: disputeRefundKey },
        });

        if (existingRefund) {
          return { idempotent: true };
        }

        if (freshPurchase.paymentStatus === PaymentStatus.REFUNDED) {
          return { idempotent: true };
        }

        const currentRefundedDecimal = new Decimal(freshPurchase.refundedAmount || 0);
        const finalPriceDecimal = new Decimal(freshPurchase.finalPrice);
        const remainingDecimal = finalPriceDecimal.minus(currentRefundedDecimal);
        const rawDisputeDecimal =
          typeof amountPaise === "number" && Number.isFinite(amountPaise) && amountPaise > 0
            ? new Decimal(amountPaise).dividedBy(100)
            : remainingDecimal;

        const recordedAmount = rawDisputeDecimal.greaterThan(remainingDecimal)
          ? remainingDecimal.greaterThan(0)
            ? remainingDecimal
            : new Decimal(0)
          : rawDisputeDecimal;

        const nextRefundedDecimal = currentRefundedDecimal.plus(recordedAmount);

        await tx.refundRecord.create({
          data: {
            purchaseId: purchase.id,
            razorpayRefundId: disputeRefundKey,
            amount: recordedAmount,
            status: "chargeback_lost",
          },
        });

        await tx.purchase.update({
          where: { id: purchase.id },
          data: {
            refundedAmount: nextRefundedDecimal,
            paymentStatus: PaymentStatus.REFUNDED,
            refundedAt: freshPurchase.refundedAt ?? new Date(),
          },
        });

        await reverseReferralReward(purchase.id, tx);

        if (freshPurchase.couponCode) {
          const appliedCoupon = await tx.coupon.findUnique({
            where: { code: freshPurchase.couponCode },
          });
          if (appliedCoupon) {
            const usageDeleted = await tx.couponUsage.deleteMany({
              where: { purchaseId: purchase.id },
            });
            if (usageDeleted.count > 0 && appliedCoupon.usageCount > 0) {
              await tx.coupon.update({
                where: { id: appliedCoupon.id },
                data: {
                  usageCount: { decrement: usageDeleted.count },
                },
              });
            }
          }
        }

        await tx.auditLog.create({
          data: {
            userId: purchase.userId,
            action: "PAYMENT_DISPUTE_LOST",
            entityType: "Purchase",
            entityId: purchase.id,
            metadata: JSON.stringify({
              disputeId,
              razorpayPaymentId,
              reasonCode: reasonCode || null,
              recordedAmount: recordedAmount.toFixed(2),
            }),
          },
        });

        await tx.notification.create({
          data: {
            userId: purchase.userId,
            title: "Payment Chargeback Resolved",
            message: `Access for your purchase has been revoked due to a lost payment dispute (Dispute ID: ${disputeId}).`,
            type: NotificationType.PURCHASE,
          },
        });

        return { idempotent: false };
      });

      return { success: true, idempotent: txResult.idempotent };
    } catch (txErr: unknown) {
      const errObj = txErr as { code?: string; message?: string };
      if (errObj?.code === "P2002") {
        return { success: true, idempotent: true };
      }
      console.error("Database transaction error during dispute lost processing:", txErr);
      return {
        success: false,
        error: errObj?.message || "Failed to process lost dispute",
        statusCode: 500,
      };
    }
  }

  // Non-lost dispute event (created, action_required, under_review, won)
  const auditAction =
    normalizedStatus === "won" ? "PAYMENT_DISPUTE_WON" : "PAYMENT_DISPUTE_OPENED";

  try {
    const existingAudit = await prisma.auditLog.findFirst({
      where: {
        entityType: "Purchase",
        entityId: purchase.id,
        action: auditAction,
        metadata: { contains: disputeId },
      },
      select: { id: true },
    });

    if (existingAudit) {
      return { success: true, idempotent: true };
    }

    await prisma.auditLog.create({
      data: {
        userId: purchase.userId,
        action: auditAction,
        entityType: "Purchase",
        entityId: purchase.id,
        metadata: JSON.stringify({
          disputeId,
          razorpayPaymentId,
          status: normalizedStatus,
          reasonCode: reasonCode || null,
          amountPaise: amountPaise ?? null,
        }),
      },
    });
    return { success: true, idempotent: false };
  } catch (err: unknown) {
    const errObj = err as { message?: string };
    console.error("Failed to record dispute audit event:", err);
    return {
      success: false,
      error: errObj?.message || "Failed to record dispute event",
      statusCode: 500,
    };
  }
}

/**
 * Handle payment.failed webhook event safely.
 * Matches the real Razorpay order/payment identifiers to the pending purchase.
 * Guarantees out-of-order protection: will NEVER regress PAID or REFUNDED purchases to FAILED.
 */
export async function handleRazorpayPaymentFailed(
  params: HandleRazorpayPaymentFailedParams
): Promise<{
  success: boolean;
  idempotent?: boolean;
  message?: string;
  error?: string;
}> {
  const { razorpayOrderId, razorpayPaymentId, errorDescription } = params;

  if (!razorpayOrderId && !razorpayPaymentId) {
    return {
      success: false,
      error: "Missing order or payment identifiers for failed payment event",
    };
  }

  let purchase: any = null;
  let isDbRecord = false;
  let dbErrorOccurred = false;

  try {
    purchase = await prisma.purchase.findFirst({
      where: {
        OR: [
          ...(razorpayOrderId ? [{ razorpayOrderId }, { id: razorpayOrderId }] : []),
          ...(razorpayPaymentId ? [{ razorpayPaymentId }] : []),
        ],
      },
    });
    if (purchase) isDbRecord = true;
  } catch (err) {
    dbErrorOccurred = true;
    console.warn("DB error looking up purchase for failed payment:", err);
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (dbErrorOccurred && (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test"))) {
    return {
      success: false,
      error: "Persistent database unavailable for failed payment processing.",
    };
  }

  if (!purchase && razorpayOrderId) {
    purchase = getDevPurchaseByOrderId(razorpayOrderId);
  }

  if (!purchase && razorpayPaymentId) {
    const devPurchases = getDevPurchases();
    purchase = devPurchases.find(
      (p) => p.razorpayPaymentId === razorpayPaymentId
    );
  }

  if (!purchase) {
    return {
      success: true,
      idempotent: true,
      message: "No associated purchase record found for failed payment",
    };
  }

  // CRITICAL Out-of-order guard:
  // If purchase is already PAID, PARTIALLY_REFUNDED, or REFUNDED, DO NOT regress to FAILED!
  if (
    purchase.paymentStatus === PaymentStatus.PAID ||
    purchase.paymentStatus === PaymentStatus.REFUNDED ||
    purchase.paymentStatus === PaymentStatus.PARTIALLY_REFUNDED
  ) {
    return {
      success: true,
      idempotent: true,
      message: `Purchase is already ${purchase.paymentStatus}; ignoring out-of-order payment.failed event`,
    };
  }

  if (purchase.paymentStatus === PaymentStatus.FAILED) {
    return {
      success: true,
      idempotent: true,
      message: "Purchase already marked FAILED",
    };
  }

  // Update only if currently PENDING
  if (isDbRecord) {
    try {
      await prisma.purchase.updateMany({
        where: {
          id: purchase.id,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: {
          paymentStatus: PaymentStatus.FAILED,
          razorpayPaymentId: razorpayPaymentId || purchase.razorpayPaymentId,
        },
      });

      if (purchase.userId) {
        await prisma.notification.create({
          data: {
            userId: purchase.userId,
            title: "Payment Failed",
            message: errorDescription
              ? `Your payment attempt could not be processed: ${errorDescription}`
              : "Your payment attempt was not successful. You can try again from the checkout page.",
            type: NotificationType.PURCHASE,
          },
        }).catch(() => {});
      }
    } catch (err: any) {
      console.error("Failed to mark purchase as FAILED in DB:", err);
      return { success: false, error: err?.message || "Failed to update purchase" };
    }
  } else {
    if (isProduction || (isRazorpayConfigured && process.env.NODE_ENV !== "test")) {
      return {
        success: false,
        error: "Persistent database required for failed payment record. In-memory update rejected.",
      };
    }
    updateDevPurchase(purchase.id, {
      paymentStatus: "FAILED",
      razorpayPaymentId: razorpayPaymentId || purchase.razorpayPaymentId,
    });
  }

  return { success: true, message: "Purchase marked FAILED" };
}

/**
 * Webhook durable idempotency and safe crash recovery helper.
 * Coordinates webhook event claims via atomic database conditional updates.
 * - PROCESSED events are acknowledged (isDuplicate: true, 200 OK)
 * - Actively held PROCESSING events (now < leaseExpiresAt) return isRetryable: true (503 Service Unavailable)
 * - Abandoned/crashed PROCESSING events (now >= leaseExpiresAt) are atomically reclaimed by exactly one worker
 * - FAILED events are retryable
 * - Every claim is fenced by a unique claimToken to prevent stale workers from overwriting newer results
 */
export async function checkAndRecordWebhookEvent(
  provider: WebhookProvider,
  eventId: string,
  eventType: string,
  rawPayload: string,
  leaseDurationMs: number = WEBHOOK_LEASE_DURATION_MS
): Promise<CheckWebhookEventResult> {
  const claimToken = crypto.randomUUID();
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

  try {
    // 1. Initial attempt: atomic insert for new events
    try {
      const created = await prisma.webhookEvent.create({
        data: {
          provider,
          eventId,
          eventType,
          payload: rawPayload,
          status: WebhookEventStatus.PROCESSING,
          claimToken,
          leaseExpiresAt,
        },
      });

      return {
        shouldProcess: true,
        eventRecordId: created.id,
        claimToken,
      };
    } catch (insertErr: any) {
      if (insertErr?.code !== "P2002") {
        throw insertErr;
      }
      // P2002 Unique constraint collision: record already exists, fall through to lookup & atomic lease resolution
    }

    // 2. Query existing record
    const existing = await prisma.webhookEvent.findUnique({
      where: {
        provider_eventId: {
          provider,
          eventId,
        },
      },
    });

    if (!existing) {
      return {
        shouldProcess: false,
        isDuplicate: true,
        error: "Unable to locate existing webhook event record after collision",
      };
    }

    // 3. Terminal states: PROCESSED or IGNORED (never reprocess)
    if (
      existing.status === WebhookEventStatus.PROCESSED ||
      existing.status === WebhookEventStatus.IGNORED
    ) {
      return {
        shouldProcess: false,
        eventRecordId: existing.id,
        isDuplicate: true,
      };
    }

    // 4. In-flight PROCESSING check:
    if (existing.status === WebhookEventStatus.PROCESSING) {
      // Lease is active if leaseExpiresAt is in the future, OR fallback if createdAt is recent
      const activeLease = existing.leaseExpiresAt
        ? existing.leaseExpiresAt.getTime() > now.getTime()
        : (now.getTime() - existing.createdAt.getTime()) < leaseDurationMs;

      if (activeLease) {
        // Genuinely active processing: return retryable so provider retries (503) rather than acknowledging as finished (200)
        return {
          shouldProcess: false,
          eventRecordId: existing.id,
          isRetryable: true,
        };
      }
    }

    // 5. Atomic Reclamation for FAILED or Expired PROCESSING:
    // Atomic conditional update ensures only ONE worker reclaims the lease among concurrent requests
    const reclaimResult = await prisma.webhookEvent.updateMany({
      where: {
        id: existing.id,
        OR: [
          { status: WebhookEventStatus.FAILED },
          {
            status: WebhookEventStatus.PROCESSING,
            OR: [
              { leaseExpiresAt: { lte: now } },
              {
                leaseExpiresAt: null,
                createdAt: { lte: new Date(now.getTime() - leaseDurationMs) },
              },
            ],
          },
        ],
      },
      data: {
        status: WebhookEventStatus.PROCESSING,
        claimToken,
        leaseExpiresAt,
        error: null,
      },
    });

    if (reclaimResult.count === 1) {
      // This worker atomically won the lease
      return {
        shouldProcess: true,
        eventRecordId: existing.id,
        claimToken,
      };
    }

    // Concurrently claimed by another worker at the same instant
    return {
      shouldProcess: false,
      eventRecordId: existing.id,
      isRetryable: true,
    };
  } catch (err: any) {
    console.error("Database error in checkAndRecordWebhookEvent (failing closed):", err);
    return {
      shouldProcess: false,
      error: err?.message || "Database connection or idempotency failure",
    };
  }
}

/**
 * Updates the WebhookEvent status with fencing token validation.
 * A worker that has lost its claimToken cannot overwrite the status established by a newer worker.
 */
export async function markWebhookEventStatus(
  eventRecordId: string | undefined,
  status: WebhookEventStatus,
  claimToken?: string,
  error?: string
): Promise<{ success: boolean; lostLease?: boolean }> {
  if (!eventRecordId) return { success: false };
  try {
    const res = await prisma.webhookEvent.updateMany({
      where: {
        id: eventRecordId,
        ...(claimToken ? { claimToken } : {}),
      },
      data: {
        status,
        error: error || null,
        processedAt: status === WebhookEventStatus.PROCESSED ? new Date() : undefined,
        leaseExpiresAt: null, // Clear lease on resolution
      },
    });

    if (claimToken && res.count === 0) {
      console.warn(
        `Worker lost lease on WebhookEvent ${eventRecordId}: claimToken mismatch. Stale worker update rejected.`
      );
      return { success: false, lostLease: true };
    }

    return { success: true };
  } catch (err) {
    console.warn("Could not update WebhookEvent status in DB:", err);
    return { success: false };
  }
}

