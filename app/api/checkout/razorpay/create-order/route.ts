import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { razorpay, isRazorpayConfigured } from "@/lib/razorpay";
import { processReferralReward } from "@/lib/services";
import { isCoursesModuleEnabled } from "@/lib/features";
import { calculateProductPricing, calculateCheckoutPricing, CouponRuleInput } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { z } from "zod";

const createOrderSchema = z.object({
  productId: z.string(),
  productType: z.enum(["EBOOK", "COURSE", "STRATEGY"]),
  couponCode: z.string().optional(),
  productTitle: z.string().optional(),
  productPrice: z.number().optional(),
  productSlug: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Please log in to purchase" }, { status: 401 });
    }

    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`checkout_order:${session.user.id || clientIp}`, { limit: 15, windowMs: 60000, failClosed: true });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many checkout requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout request parameters" }, { status: 400 });
    }

    const { productId, productType, couponCode } = parsed.data;
    const userId = session.user.id;

    if (productType === "COURSE" && !isCoursesModuleEnabled()) {
      return NextResponse.json(
        { error: "Video courses are temporarily unavailable for new purchases." },
        { status: 403 }
      );
    }

    // Fetch product details strictly from PostgreSQL database.
    // Client prices are NEVER trusted to prevent payment gateway bypass & price manipulation attacks.
    let title: string | null = null;
    let price: number | null = null;
    let itemSlug: string = "";
    let canonicalProductId: string = productId;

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
          itemSlug = ebook.slug;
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
          itemSlug = strategy.slug;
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
          itemSlug = course.slug;
        }
      }
    } catch (dbErr) {
      console.error("Database error querying product for checkout:", dbErr);
      return NextResponse.json(
        { error: "Database service temporarily unavailable. Please try again." },
        { status: 503 }
      );
    }

    // Reject nonexistent or inactive products
    if (!title || price === null || price <= 0) {
      return NextResponse.json(
        { error: "Product not found or is currently unavailable." },
        { status: 404 }
      );
    }

    // Apply centralized automatic 10% discount (paid eBooks & Strategies) before optional coupon
    const basePricing = calculateProductPricing(price, productType);

    // Check discount coupons strictly in PostgreSQL against the discounted selling price
    let validatedCoupon: CouponRuleInput | null = null;
    let normalizedCouponCode: string | null = null;
    if (couponCode && couponCode.trim()) {
      normalizedCouponCode = couponCode.toUpperCase().trim();
      try {
        const coupon = await prisma.coupon.findUnique({
          where: { code: normalizedCouponCode },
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
        console.warn("Coupon validation query error:", couponErr);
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
    const finalPricePaise = checkoutPricing.finalPricePaise;

    // Free order bypass (with atomic coupon quota transaction)
    if (finalPricePaise === 0) {
      const freeId = `free_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      let purchaseId = freeId;
      try {
        const purchase = await prisma.$transaction(async (tx) => {
          const created = await tx.purchase.create({
            data: {
              userId,
              productId: canonicalProductId,
              productType,
              originalPrice,
              discountAmount,
              finalPrice: 0,
              couponCode: normalizedCouponCode,
              paymentStatus: "PAID",
              stripePaymentId: freeId,
            },
          });

          if (normalizedCouponCode) {
            const appliedCoupon = await tx.coupon.findUnique({
              where: { code: normalizedCouponCode },
            });
            if (!appliedCoupon || !appliedCoupon.active) {
              throw new Error("COUPON_INVALID: Coupon is no longer active.");
            }
            const userUsageCount = await tx.couponUsage.count({
              where: { couponId: appliedCoupon.id, userId },
            });
            if (userUsageCount >= (appliedCoupon.perUserLimit || 1)) {
              throw new Error("COUPON_LIMIT_REACHED: Per-user coupon redemption limit reached.");
            }
            const claimed = await tx.coupon.updateMany({
              where: {
                id: appliedCoupon.id,
                active: true,
                usageCount: { lt: appliedCoupon.usageLimit },
              },
              data: { usageCount: { increment: 1 } },
            });
            if (claimed.count !== 1) {
              throw new Error("COUPON_LIMIT_REACHED: Coupon usage limit has been reached.");
            }
            await tx.couponUsage.create({
              data: {
                couponId: appliedCoupon.id,
                userId,
                purchaseId: created.id,
              },
            });
          }

          return created;
        });
        purchaseId = purchase.id;
      } catch (dbErr: any) {
        if (typeof dbErr?.message === "string" && (dbErr.message.startsWith("COUPON_LIMIT_REACHED:") || dbErr.message.startsWith("COUPON_INVALID:"))) {
          return NextResponse.json(
            { error: dbErr.message.split(": ")[1] || "Coupon limit reached." },
            { status: 400 }
          );
        }
        console.error("Database error creating free purchase:", dbErr);
        return NextResponse.json(
          { error: "Database unavailable to record free purchase. Please try again later." },
          { status: 503 }
        );
      }

      try {
        await processReferralReward(userId, purchaseId, productType, 0);
      } catch {}

      return NextResponse.json({
        success: true,
        freePurchase: true,
        redirectUrl: `/dashboard/library?purchased=true&id=${purchaseId}`,
      });
    }

    const orderDescription =
      productType === "EBOOK"
        ? "TradeGin Trading eBook"
        : productType === "STRATEGY"
        ? "TradeGin Strategy Playbook"
        : "TradeGin Masterclass Video";

    // Try real Razorpay order if gateway is truly configured
    let razorpayOrder: any = null;
    if (isRazorpayConfigured) {
      try {
        const options = {
          amount: finalPricePaise, // exact integer paise
          currency: "INR",
          receipt: `rcpt_${Date.now().toString().slice(-8)}`,
          notes: {
            userId,
            productId: canonicalProductId,
            productType,
            couponCode: normalizedCouponCode || "",
          },
        };
        razorpayOrder = await razorpay.orders.create(options);
      } catch (rzpErr: any) {
        console.error("Real Razorpay API order creation failed:", rzpErr?.message || rzpErr);
        return NextResponse.json(
          { error: "Payment gateway is temporarily unavailable. Please try again." },
          { status: 502 }
        );
      }
    }

    // If Razorpay gateway is not configured:
    if (!razorpayOrder) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Payment gateway is unavailable or undergoing maintenance. Please retry in a few moments." },
          { status: 503 }
        );
      }

      // Dev/Sandbox simulation ONLY for local testing when keys are not set
      const simOrderId = `order_sim_${Date.now()}`;
      try {
        await prisma.purchase.create({
          data: {
            userId,
            productId: canonicalProductId,
            productType,
            originalPrice,
            discountAmount,
            finalPrice,
            couponCode: normalizedCouponCode,
            paymentStatus: "PENDING",
            stripePaymentId: simOrderId,
            stripeSessionId: simOrderId,
          },
        });
      } catch (simErr) {
        console.error("Failed to create simulated pending order:", simErr);
        return NextResponse.json(
          { error: "Database unavailable to record simulated order." },
          { status: 503 }
        );
      }

      return NextResponse.json({
        success: true,
        simulated: true,
        orderId: simOrderId,
        amount: finalPricePaise,
        currency: "INR",
        key: "rzp_test_placeholder",
        productName: title,
        description: orderDescription,
        prefill: {
          name: session.user.name || "Trader",
          email: session.user.email || "",
        },
      });
    }

    // Real Razorpay order succeeded - persist pending purchase
    try {
      await prisma.purchase.create({
        data: {
          userId,
          productId: canonicalProductId,
          productType,
          originalPrice,
          discountAmount,
          finalPrice,
          couponCode: normalizedCouponCode,
          paymentStatus: "PENDING",
          razorpayOrderId: razorpayOrder.id,
          stripePaymentId: razorpayOrder.id,
          stripeSessionId: razorpayOrder.id,
        },
      });
    } catch (dbErr) {
      console.error("Database error creating pending purchase for Razorpay order:", dbErr);
      return NextResponse.json(
        { error: "Database unavailable to record pending order. Please try again." },
        { status: 503 }
      );
    }

    const publicRazorpayKey =
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;

    return NextResponse.json({
      success: true,
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      key: publicRazorpayKey,
      productName: title,
      description: orderDescription,
      prefill: {
        name: session.user.name || "Trader",
        email: session.user.email || "",
      },
    });
  } catch (error: any) {
    console.error("Razorpay order creation error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create payment order" },
      { status: 500 }
    );
  }
}
