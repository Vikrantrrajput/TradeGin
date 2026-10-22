import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/db";
import { processReferralReward } from "@/lib/services";
import { ProductType } from "@prisma/client";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event: any;

  if (!webhookSecret || !sig) {
    console.warn("Stripe webhook received without secret or signature; rejecting unverified payload.");
    return NextResponse.json({ error: "Missing webhook secret or signature" }, { status: 400 });
  }

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: any) {
    console.error(`Webhook signature verification failed: ${err.message}`);
    return NextResponse.json({ error: "Webhook signature verification failed" }, { status: 400 });
  }

  // Handle successful checkout session
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const metadata = session.metadata;

    if (!metadata?.userId || !metadata?.productId) {
      console.warn("Webhook checkout session missing user/product metadata");
      return NextResponse.json({ received: true });
    }

    const { userId, productId, productType, couponCode, finalPrice } = metadata;
    const paymentIntentId = session.payment_intent as string;

    try {
      // Idempotency check: avoid double-crediting
      const existingPurchase = await prisma.purchase.findFirst({
        where: {
          OR: [
            { stripePaymentId: paymentIntentId },
            { stripeSessionId: session.id },
          ],
        },
      });

      if (existingPurchase) {
        console.log(`Purchase already processed for session ${session.id}`);
        return NextResponse.json({ received: true });
      }

      // Record purchase
      const purchase = await prisma.purchase.create({
        data: {
          userId,
          productId,
          productType: (productType as ProductType) || "EBOOK",
          originalPrice: Number(finalPrice) || 0,
          finalPrice: Number(finalPrice) || 0,
          couponCode: couponCode || null,
          stripeSessionId: session.id,
          stripePaymentId: paymentIntentId || session.id,
          paymentStatus: "PAID",
        },
      });

      // Attribute referral reward
      await processReferralReward(
        userId,
        purchase.id,
        (productType as any) || "EBOOK",
        Number(finalPrice) || 0
      );

      // Notification
      await prisma.notification.create({
        data: {
          userId,
          title: "Purchase Confirmed",
          message: `Your order has been completed successfully! The item is now available in your personal library.`,
          type: "PURCHASE",
        },
      });
    } catch (dbError) {
      console.error("Database error processing stripe webhook:", dbError);
      return NextResponse.json({ error: "Failed to persist purchase" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
