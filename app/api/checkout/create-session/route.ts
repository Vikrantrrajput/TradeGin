import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { isCoursesModuleEnabled } from "@/lib/features";
import { processReferralReward } from "@/lib/services";
import { calculateProductPricing, calculateCheckoutPricing, CouponRuleInput } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { z } from "zod";

const checkoutSchema = z.object({
  productId: z.string(),
  productType: z.enum(["EBOOK", "COURSE", "STRATEGY"]),
  couponCode: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Please log in to purchase" }, { status: 401 });
    }

    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`checkout_session:${session.user.id || clientIp}`, { limit: 15, windowMs: 60000, failClosed: true });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many checkout requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout request" }, { status: 400 });
    }

    const { productId, productType, couponCode } = parsed.data;
    const userId = session.user.id;

    if (productType === "COURSE" && !isCoursesModuleEnabled()) {
      return NextResponse.json(
        { error: "Video courses are temporarily unavailable for purchase." },
        { status: 403 }
      );
    }

    // Fetch product info strictly from PostgreSQL
    let title: string | null = null;
    let price: number | null = null;
    let canonicalProductId = productId;

    try {
      if (productType === "EBOOK") {
        const ebook = await prisma.ebook.findFirst({
          where: {
            active: true,
            OR: [{ id: productId }, { slug: productId }],
          },
        });
        if (ebook) {
          canonicalProductId = ebook.id;
          title = ebook.title;
          price = Number(ebook.price);
        }
      } else if (productType === "STRATEGY") {
        const strategy = await prisma.strategy.findFirst({
          where: {
            active: true,
            OR: [{ id: productId }, { slug: productId }],
          },
        });
        if (strategy) {
          canonicalProductId = strategy.id;
          title = strategy.title;
          price = Number(strategy.price);
        }
      } else {
        const course = await prisma.course.findFirst({
          where: {
            active: true,
            OR: [{ id: productId }, { slug: productId }],
          },
        });
        if (course) {
          canonicalProductId = course.id;
          title = course.title;
          price = Number(course.price);
        }
      }
    } catch (dbErr) {
      console.error("Database error in Stripe checkout session:", dbErr);
      return NextResponse.json(
        { error: "Database service temporarily unavailable." },
        { status: 503 }
      );
    }

    if (!title || price === null || price <= 0) {
      return NextResponse.json(
        { error: "Product not found or is currently unavailable." },
        { status: 404 }
      );
    }

    // Apply centralized automatic 10% discount (paid eBooks & Strategies) before optional coupon
    const basePricing = calculateProductPricing(price, productType);

    // Check discount strictly against PostgreSQL on discounted selling price
    let validatedCoupon: CouponRuleInput | null = null;
    if (couponCode) {
      const normalizedCode = couponCode.toUpperCase().trim();
      try {
        const coupon = await prisma.coupon.findUnique({
          where: { code: normalizedCode },
        });

        if (!coupon || !coupon.active) {
          return NextResponse.json(
            { error: "Invalid or inactive coupon code." },
            { status: 400 }
          );
        }

        if (coupon.startsAt && new Date(coupon.startsAt) > new Date()) {
          return NextResponse.json(
            { error: "This coupon code is not yet active." },
            { status: 400 }
          );
        }

        if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
          return NextResponse.json(
            { error: "This coupon code has expired." },
            { status: 400 }
          );
        }

        if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
          return NextResponse.json(
            { error: "This coupon has reached its maximum total redemption limit." },
            { status: 400 }
          );
        }

        if (coupon.minOrderValue && basePricing.sellingPriceInr < Number(coupon.minOrderValue)) {
          return NextResponse.json(
            { error: `A minimum order value of ₹${coupon.minOrderValue} is required to use this coupon.` },
            { status: 400 }
          );
        }

        // Per-user redemption limit guard
        const userUsageCount = await prisma.couponUsage.count({
          where: {
            couponId: coupon.id,
            userId,
          },
        });
        if (userUsageCount >= (coupon.perUserLimit || 1)) {
          return NextResponse.json(
            { error: "You have already reached the maximum redemption limit for this promotional coupon." },
            { status: 400 }
          );
        }

        validatedCoupon = {
          discountType: coupon.discountType,
          discountValue: Number(coupon.discountValue),
          maxDiscountAmount: coupon.maxDiscountAmount ? Number(coupon.maxDiscountAmount) : null,
        };
      } catch (couponErr: any) {
        if (couponErr instanceof Response || couponErr?.status === 400) throw couponErr;
        console.warn("Coupon lookup failed in checkout session:", couponErr);
        return NextResponse.json(
          { error: "Unable to validate coupon. Please try again." },
          { status: 503 }
        );
      }
    }

    const checkoutPricing = calculateCheckoutPricing(price, productType, validatedCoupon);
    const originalPrice = checkoutPricing.originalPriceInr;
    const discountAmount = checkoutPricing.totalDiscountInr;
    const finalPrice = checkoutPricing.finalPriceInr;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    // Disable unverified mock Stripe purchase fulfillment
    const isMockStripe =
      !process.env.STRIPE_SECRET_KEY ||
      process.env.STRIPE_SECRET_KEY.includes("mock") ||
      process.env.STRIPE_SECRET_KEY.includes("placeholder");

    // Legitimate 100% discount free purchase
    if (checkoutPricing.finalPricePaise === 0) {
      try {
        const freePaymentId = `free_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        const purchase = await prisma.purchase.create({
          data: {
            userId,
            productId: canonicalProductId,
            productType,
            originalPrice,
            discountAmount,
            finalPrice: 0,
            couponCode: couponCode ? couponCode.toUpperCase().trim() : null,
            paymentStatus: "PAID",
            stripePaymentId: freePaymentId,
          },
        });

        // Record coupon usage on free order
        if (couponCode) {
          const appliedCoupon = await prisma.coupon.findUnique({
            where: { code: couponCode.toUpperCase().trim() },
          });
          if (appliedCoupon) {
            await prisma.couponUsage.create({
              data: {
                couponId: appliedCoupon.id,
                userId,
                purchaseId: purchase.id,
              },
            });
            await prisma.coupon.update({
              where: { id: appliedCoupon.id },
              data: { usageCount: { increment: 1 } },
            });
          }
        }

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
            unit_amount: checkoutPricing.finalPricePaise,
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
