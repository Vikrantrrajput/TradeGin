import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { WebhookProvider, WebhookEventStatus } from "@prisma/client";
import {
  fulfillRazorpayPayment,
  handleRazorpayRefund,
  handleRazorpayDispute,
  handleRazorpayPaymentFailed,
  checkAndRecordWebhookEvent,
  markWebhookEventStatus,
} from "@/lib/payment-fulfillment";
import { razorpay, isRazorpayConfigured } from "@/lib/razorpay";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let rawBody: string = "";
  let eventRecordId: string | undefined;
  let currentClaimToken: string | undefined;

  try {
    // 1. Read Raw Body as Byte Buffer (Fix 5: guarantees byte-level signature integrity without UTF roundtrip loss)
    const rawBuffer = Buffer.from(await req.arrayBuffer());
    rawBody = rawBuffer.toString("utf-8");
    const signature = req.headers.get("x-razorpay-signature");
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("Razorpay webhook configuration error: RAZORPAY_WEBHOOK_SECRET is not configured on the server.");
      return NextResponse.json(
        { error: "Webhook secret is not configured on the server" },
        { status: 500 }
      );
    }

    if (!signature) {
      return NextResponse.json(
        { error: "Missing required x-razorpay-signature header" },
        { status: 400 }
      );
    }

    // 2. Cryptographic HMAC-SHA256 Signature Verification with Constant-Time Equality
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBuffer)
      .digest("hex");

    const sigBuf = Buffer.from(signature, "utf-8");
    const expBuf = Buffer.from(expectedSignature, "utf-8");

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      console.error("Razorpay webhook signature verification failed. Possible payload tampering.");
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 400 }
      );
    }

    // 3. Parse JSON Body ONLY after Cryptographic Signature Verification
    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const eventType = event.event;

    // Fix 2: Primary event ID is from x-razorpay-event-id header or event payload event_id.
    // Deterministic fallback avoids Date.now() to prevent duplicate fulfillment upon re-delivery.
    const headerEventId = req.headers.get("x-razorpay-event-id")?.trim();
    const payloadEventId = (
      typeof event.event_id === "string"
        ? event.event_id
        : typeof event.id === "string"
        ? event.id
        : undefined
    )?.trim();

    let eventId = headerEventId || payloadEventId;

    if (!eventId) {
      const paymentEntityId = event.payload?.payment?.entity?.id;
      const orderEntityId = event.payload?.order?.entity?.id;
      const refundEntityId = event.payload?.refund?.entity?.id;

      const entityKey = refundEntityId || paymentEntityId || orderEntityId;
      if (entityKey) {
        eventId = `${eventType}:${entityKey}`;
      } else {
        return NextResponse.json(
          { error: "Malformed webhook payload: missing event identifier and entity keys" },
          { status: 400 }
        );
      }
    }

    // 4. Durable Idempotency & Safe Crash Recovery Check
    const {
      shouldProcess,
      eventRecordId: recordedId,
      claimToken,
      isRetryable,
      error: idempotencyError,
    } = await checkAndRecordWebhookEvent(
      WebhookProvider.RAZORPAY,
      eventId,
      eventType,
      rawBody
    );
    eventRecordId = recordedId;
    currentClaimToken = claimToken;

    if (idempotencyError) {
      console.error("Webhook processing halted: database idempotency check failed closed:", idempotencyError);
      return NextResponse.json(
        { error: "Temporary service unavailable during event logging" },
        { status: 503 }
      );
    }

    if (isRetryable) {
      // Event is currently being processed by another active worker; return 503 so gateway retries
      return NextResponse.json(
        { error: "Webhook event currently processing by an active worker; please retry" },
        { status: 503, headers: { "Retry-After": "30" } }
      );
    }

    if (!shouldProcess) {
      // Event has already reached terminal completion (PROCESSED or IGNORED)
      return NextResponse.json(
        { received: true, message: "Webhook event already processed" },
        { status: 200 }
      );
    }

    // Helper to enforce fencing: if worker lost lease, return retryable 503 rather than acknowledging completion
    const finalizeEvent = async (
      status: WebhookEventStatus,
      errorMessage?: string
    ): Promise<NextResponse | null> => {
      if (!eventRecordId) return null;
      const res = await markWebhookEventStatus(
        eventRecordId,
        status,
        currentClaimToken,
        errorMessage
      );
      if (res.lostLease) {
        console.warn(
          `Webhook worker lost lease on event ${eventRecordId} prior to status finalization (${status}). Returning 503.`
        );
        return NextResponse.json(
          { error: "Webhook worker lost lease claim before status finalization; retrying" },
          { status: 503, headers: { "Retry-After": "10" } }
        );
      }
      return null;
    };

    // 5. Handle Supported Events
    switch (eventType) {
      case "payment.captured": {
        const payment = event.payload?.payment?.entity;
        if (!payment) {
          const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, "Missing payment entity");
          if (lostLease) return lostLease;
          return NextResponse.json({ received: true });
        }

        const razorpayOrderId = payment.order_id;
        const razorpayPaymentId = payment.id;
        const amountPaise = payment.amount;
        const currency = payment.currency;

        if (!razorpayOrderId) {
          const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, "Payment has no associated order_id");
          if (lostLease) return lostLease;
          return NextResponse.json({ received: true });
        }

        const result = await fulfillRazorpayPayment({
          razorpayOrderId,
          razorpayPaymentId,
          expectedAmountPaise: amountPaise,
          currency,
          source: "WEBHOOK",
        });

        if (!result.success) {
          const lostLease = await finalizeEvent(WebhookEventStatus.FAILED, result.error);
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: result.error || "Fulfillment failed" },
            { status: result.statusCode || 500 }
          );
        }

        const lostLease = await finalizeEvent(WebhookEventStatus.PROCESSED);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, status: "fulfilled" });
      }

      case "order.paid": {
        const order = event.payload?.order?.entity;
        const payment = event.payload?.payment?.entity;
        const razorpayOrderId = order?.id;
        let razorpayPaymentId = payment?.id;
        const amountPaise = order?.amount_paid || order?.amount;
        const currency = order?.currency;

        if (!razorpayOrderId) {
          const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, "Missing order id in order.paid");
          if (lostLease) return lostLease;
          return NextResponse.json({ received: true });
        }

        // Fix 1: If payment?.id is missing, attempt to resolve the real payment ID using Razorpay API
        if (!razorpayPaymentId && isRazorpayConfigured) {
          try {
            const payments = await razorpay.orders.fetchPayments(razorpayOrderId);
            const successfulPayment =
              payments?.items?.find(
                (p: any) => p.status === "captured" || p.status === "authorized"
              ) || payments?.items?.[0];
            if (successfulPayment?.id) {
              razorpayPaymentId = successfulPayment.id;
            }
          } catch (fetchErr: any) {
            console.error(
              "Failed to fetch payments for order in order.paid webhook:",
              fetchErr?.message || fetchErr
            );
          }
        }

        // If STILL unresolved, defer fulfillment (never fabricate synthetic payment IDs)
        if (!razorpayPaymentId) {
          const lostLease = await finalizeEvent(
            WebhookEventStatus.FAILED,
            "Missing genuine payment entity/id in order.paid; deferred for retry or payment.captured"
          );
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: "Payment record unresolved for order.paid; deferred" },
            { status: 500 }
          );
        }

        const result = await fulfillRazorpayPayment({
          razorpayOrderId,
          razorpayPaymentId,
          expectedAmountPaise: amountPaise,
          currency,
          source: "WEBHOOK",
        });

        if (!result.success) {
          const lostLease = await finalizeEvent(WebhookEventStatus.FAILED, result.error);
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: result.error || "Fulfillment failed" },
            { status: result.statusCode || 500 }
          );
        }

        const lostLease = await finalizeEvent(WebhookEventStatus.PROCESSED);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, status: "fulfilled" });
      }

      case "refund.processed": {
        const refund = event.payload?.refund?.entity;
        if (!refund) {
          const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, "Missing refund entity");
          if (lostLease) return lostLease;
          return NextResponse.json({ received: true });
        }

        const razorpayPaymentId = refund.payment_id;
        const refundId = refund.id;
        const refundAmountPaise = refund.amount;

        const result = await handleRazorpayRefund({
          razorpayPaymentId,
          refundId,
          refundAmountPaise,
        });

        if (!result.success) {
          const lostLease = await finalizeEvent(WebhookEventStatus.FAILED, result.error);
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: result.error || "Refund processing failed" },
            { status: result.statusCode || 500 }
          );
        }

        const lostLease = await finalizeEvent(WebhookEventStatus.PROCESSED);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, status: "refund_processed" });
      }

      case "payment.failed": {
        const payment = event.payload?.payment?.entity;
        const razorpayOrderId = payment?.order_id;
        const razorpayPaymentId = payment?.id;
        const errorCode = payment?.error_code;
        const errorDescription = payment?.error_description;

        const result = await handleRazorpayPaymentFailed({
          razorpayOrderId,
          razorpayPaymentId,
          errorCode,
          errorDescription,
        });

        if (!result.success) {
          const lostLease = await finalizeEvent(WebhookEventStatus.FAILED, result.error);
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: result.error || "Recording payment failure failed" },
            { status: 500 }
          );
        }

        const lostLease = await finalizeEvent(WebhookEventStatus.PROCESSED);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, status: "payment_failed_recorded" });
      }

      case "payment.dispute.created":
      case "payment.dispute.lost":
      case "payment.dispute.won":
      case "payment.dispute.closed": {
        const dispute = event.payload?.dispute?.entity;
        if (!dispute) {
          const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, "Missing dispute entity");
          if (lostLease) return lostLease;
          return NextResponse.json({ received: true });
        }

        const fallbackStatus = eventType.split(".").pop() || "created";
        const effectiveStatus = String(dispute.status || fallbackStatus).toLowerCase();

        const result = await handleRazorpayDispute({
          disputeId: dispute.id,
          razorpayPaymentId: dispute.payment_id,
          amountPaise: dispute.amount,
          status: effectiveStatus,
          reasonCode: dispute.reason_code,
        });

        if (!result.success) {
          const lostLease = await finalizeEvent(WebhookEventStatus.FAILED, result.error);
          if (lostLease) return lostLease;
          return NextResponse.json(
            { error: result.error || "Dispute processing failed" },
            { status: result.statusCode || 500 }
          );
        }

        const lostLease = await finalizeEvent(WebhookEventStatus.PROCESSED);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, status: `dispute_${effectiveStatus}` });
      }

      default: {
        // Unknown or unhandled event: acknowledge receipt safely so Razorpay does not retry indefinitely
        const lostLease = await finalizeEvent(WebhookEventStatus.IGNORED, `Unhandled event type: ${eventType}`);
        if (lostLease) return lostLease;
        return NextResponse.json({ received: true, message: "Event ignored" });
      }
    }
  } catch (error: any) {
    console.error("Unhandled Razorpay webhook processing error:", error?.message || error);
    try {
      if (eventRecordId) {
        const res = await markWebhookEventStatus(eventRecordId, WebhookEventStatus.FAILED, currentClaimToken, error?.message);
        if (res.lostLease) {
          return NextResponse.json(
            { error: "Webhook worker lost lease claim before status finalization; retrying" },
            { status: 503, headers: { "Retry-After": "10" } }
          );
        }
      }
    } catch {}
    return NextResponse.json(
      { error: "Internal server error processing webhook" },
      { status: 500 }
    );
  }
}
