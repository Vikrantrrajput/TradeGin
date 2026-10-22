import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { fulfillRazorpayPayment } from "@/lib/payment-fulfillment";
import crypto from "crypto";
import { z } from "zod";

const verifySchema = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string().optional(),
  simulated: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification data" }, { status: 400 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, simulated } = parsed.data;

    const isProduction = process.env.NODE_ENV === "production";

    // Strict Anti-Bypass Guard: Simulation is strictly forbidden in production or when real gateway is enabled
    if (simulated) {
      if (isProduction || isRazorpayConfigured) {
        return NextResponse.json(
          { error: "Simulated payment verification is strictly prohibited in production environment." },
          { status: 403 }
        );
      }
    }

    // Cryptographic Signature Verification (HMAC SHA-256 with constant-time equality check)
    if (isRazorpayConfigured || isProduction) {
      if (!razorpay_signature) {
        return NextResponse.json(
          { error: "Payment verification failed: Missing required gateway signature." },
          { status: 400 }
        );
      }

      const secret = process.env.RAZORPAY_KEY_SECRET || "";
      if (!secret) {
        return NextResponse.json(
          { error: "Server configuration error: Gateway secret not found." },
          { status: 500 }
        );
      }

      const hmac = crypto.createHmac("sha256", secret);
      hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
      const generatedSignature = hmac.digest("hex");

      const genBuf = Buffer.from(generatedSignature, "utf-8");
      const sigBuf = Buffer.from(razorpay_signature, "utf-8");

      if (genBuf.length !== sigBuf.length || !crypto.timingSafeEqual(genBuf, sigBuf)) {
        console.error("Cryptographic Razorpay signature mismatch detected!", {
          orderId: razorpay_order_id,
          paymentId: razorpay_payment_id,
        });
        return NextResponse.json(
          { error: "Payment verification failed: Cryptographic signature mismatch. Possible tampering detected." },
          { status: 400 }
        );
      }
    }

    // Delegate to shared, atomic payment fulfillment service
    const result = await fulfillRazorpayPayment({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      expectedUserId: session.user.id,
      source: "CLIENT_VERIFY",
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Payment fulfillment failed" },
        { status: result.statusCode || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.idempotent ? "Payment already verified" : "Payment successfully verified",
      redirectUrl: result.redirectUrl || `/dashboard/library?purchased=true&id=${result.purchaseId}`,
    });
  } catch (error: any) {
    console.error("Payment verification error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to verify payment" },
      { status: 500 }
    );
  }
}
