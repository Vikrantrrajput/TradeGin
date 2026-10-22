import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { processReferralReward } from "@/lib/services";
import { z } from "zod";

const checkoutSchema = z.object({
  productId: z.string(),
  productType: z.enum(["EBOOK", "COURSE"]),
  couponCode: z.string().optional(),
});

// Fallback catalog pricing for instant demo or seeded products
const fallbackCatalog: Record<string, { title: string; price: number; type: "EBOOK" | "COURSE" }> = {
  "eb-1": { title: "Mastering Price Action Trading in Indian Markets", price: 499, type: "EBOOK" },
  "eb-2": { title: "The Ultimate Guide to Options Greeks & Strategies", price: 699, type: "EBOOK" },
  "eb-3": { title: "Risk Management & The Disciplined Trader's Mindset", price: 399, type: "EBOOK" },
  "cs-1": { title: "Complete Stock Market & Price Action Masterclass", price: 2499, type: "COURSE" },
  "cs-2": { title: "Bank Nifty & Nifty Intraday Options Playbook", price: 2999, type: "COURSE" },
};

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Please log in to purchase" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout request" }, { status: 400 });
    }

    const { productId, productType, couponCode } = parsed.data;
    const userId = session.user.id;

    // Fetch product info from DB or fallback catalog
    let title = "Trading Educational Product";
    let price = 499;

    try {
      if (productType === "EBOOK") {
        const ebook = await prisma.ebook.findUnique({ where: { id: productId } });
        if (ebook) {
          title = ebook.title;
          price = Number(ebook.price);
        } else if (fallbackCatalog[productId]) {
          title = fallbackCatalog[productId].title;
          price = fallbackCatalog[productId].price;
        }
      } else {
        const course = await prisma.course.findUnique({ where: { id: productId } });
        if (course) {
          title = course.title;
          price = Number(course.price);
        } else if (fallbackCatalog[productId]) {
          title = fallbackCatalog[productId].title;
          price = fallbackCatalog[productId].price;
        }
      }
    } catch {
      if (fallbackCatalog[productId]) {
        title = fallbackCatalog[productId].title;
        price = fallbackCatalog[productId].price;
      }
    }

    // Check discount
    let discountAmount = 0;
    if (couponCode) {
      const normalizedCode = couponCode.toUpperCase().trim();
      try {
        const coupon = await prisma.coupon.findUnique({
          where: { code: normalizedCode },
        });

        if (coupon && coupon.active) {
          const notExpired = !coupon.expiresAt || new Date(coupon.expiresAt) >= new Date();
          const limitOk = !coupon.usageLimit || coupon.usageCount < coupon.usageLimit;
          const minOrderOk = !coupon.minOrderValue || price >= Number(coupon.minOrderValue);

          if (notExpired && limitOk && minOrderOk) {
            if (coupon.discountType === "PERCENTAGE") {
              discountAmount = (price * Number(coupon.discountValue)) / 100;
            } else {
              discountAmount = Number(coupon.discountValue);
            }
          }
        } else {
          // Fallback test coupons
          if (normalizedCode === "TRADE100") discountAmount = 100;
          if (normalizedCode === "TRADE200") discountAmount = 200;
        }
      } catch {
        if (normalizedCode === "TRADE100") discountAmount = 100;
        if (normalizedCode === "TRADE200") discountAmount = 200;
      }
    }

    discountAmount = Math.min(price, Math.round(discountAmount));
    const finalPrice = Math.max(0, price - discountAmount);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    // Disable unverified mock Stripe purchase fulfillment
    const isMockStripe =
      !process.env.STRIPE_SECRET_KEY ||
      process.env.STRIPE_SECRET_KEY.includes("mock") ||
      process.env.STRIPE_SECRET_KEY.includes("placeholder");

    // Legitimate 100% discount free purchase
    if (finalPrice === 0) {
      try {
        const purchase = await prisma.purchase.create({
          data: {
            userId,
            productId,
            productType,
            originalPrice: price,
            discountAmount,
            finalPrice: 0,
            couponCode: couponCode || null,
            paymentStatus: "PAID",
            stripePaymentId: `free_${Date.now()}_${Math.random().toString(36).substring(7)}`,
          },
        });

        return NextResponse.json({
          success: true,
          freePurchase: true,
          url: `/dashboard/library?purchased=true&id=${purchase.id}`,
        });
      } catch (dbErr) {
        console.error("DB purchase creation error:", dbErr);
        return NextResponse.json({
          success: true,
          freePurchase: true,
          url: `/dashboard/library?purchased=true`,
        });
      }
    }

    // Disallow unverified mock fulfillment for paid products
    if (isMockStripe) {
      return NextResponse.json(
        {
          error: "Stripe payment gateway is not active. Please complete your purchase using Razorpay.",
        },
        { status: 503 }
      );
    }

    // Real Stripe Checkout Session creation
    const stripeSession = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: "inr",
            product_data: {
              name: title,
              description: `TradeGin ${productType === "EBOOK" ? "Trading eBook" : "Video Masterclass"} - Lifetime Library Access`,
            },
            unit_amount: Math.round(finalPrice * 100),
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${appUrl}/dashboard/library?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/${productType === "EBOOK" ? "ebooks" : "courses"}`,
      customer_email: session.user.email || undefined,
      metadata: {
        userId,
        productId,
        productType,
        couponCode: couponCode || "",
        finalPrice: String(finalPrice),
      },
    });

    return NextResponse.json({ success: true, url: stripeSession.url });
  } catch (error: any) {
    console.error("Checkout session creation error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
