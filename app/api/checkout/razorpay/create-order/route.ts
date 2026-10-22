import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { razorpay, isRazorpayConfigured } from "@/lib/razorpay";
import { processReferralReward } from "@/lib/services";
import {
  getDevEbookById,
  getDevEbookBySlug,
  getDevCourseById,
  getDevCourseBySlug,
  createDevPurchase,
} from "@/lib/dev-store";
import { z } from "zod";

const createOrderSchema = z.object({
  productId: z.string(),
  productType: z.enum(["EBOOK", "COURSE"]),
  couponCode: z.string().optional(),
  productTitle: z.string().optional(),
  productPrice: z.number().optional(),
  productSlug: z.string().optional(),
});

const fallbackCatalog: Record<
  string,
  { title: string; price: number; type: "EBOOK" | "COURSE"; slug: string }
> = {
  "eb-1": {
    title: "Mastering Price Action Trading in Indian Markets",
    price: 499,
    type: "EBOOK",
    slug: "mastering-price-action-trading",
  },
  "eb-2": {
    title: "The Ultimate Guide to Options Greeks & Strategies",
    price: 699,
    type: "EBOOK",
    slug: "options-greeks-strategies",
  },
  "eb-3": {
    title: "Risk Management & The Disciplined Trader's Mindset",
    price: 399,
    type: "EBOOK",
    slug: "risk-management-mindset",
  },
  "eb-4": {
    title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
    price: 449,
    type: "EBOOK",
    slug: "technical-indicators-decoded",
  },
  "eb-5": {
    title: "Swing Trading Strategies for Indian Equities",
    price: 549,
    type: "EBOOK",
    slug: "swing-trading-strategies-equities",
  },
  "eb-6": {
    title: "Candlestick Patterns Encyclopedia",
    price: 599,
    type: "EBOOK",
    slug: "candlestick-patterns-encyclopedia",
  },
  "eb-generic": {
    title: "TradeGin Trading Guide",
    price: 499,
    type: "EBOOK",
    slug: "mastering-price-action-trading",
  },
  "cs-1": {
    title: "Complete Stock Market & Price Action Masterclass",
    price: 2499,
    type: "COURSE",
    slug: "complete-stock-market-masterclass",
  },
  "cs-2": {
    title: "Bank Nifty & Nifty Intraday Options Playbook",
    price: 2999,
    type: "COURSE",
    slug: "bank-nifty-options-playbook",
  },
  "cs-3": {
    title: "Advanced Institutional Order Flow & Volume Profile",
    price: 3499,
    type: "COURSE",
    slug: "institutional-order-flow",
  },
  "cs-4": {
    title: "Algorithmic & Systematic Trading for Beginners",
    price: 2799,
    type: "COURSE",
    slug: "systematic-trading-beginners",
  },
  "cs-generic": {
    title: "Complete Stock Market Masterclass",
    price: 2499,
    type: "COURSE",
    slug: "complete-stock-market-masterclass",
  },
};

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Please log in to purchase" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout request parameters" }, { status: 400 });
    }

    const { productId, productType, couponCode } = parsed.data;
    const userId = session.user.id;

    // Fetch product details strictly from Server Authorities: DB -> dev-store -> fallbackCatalog
    // Client prices are NEVER trusted to prevent payment gateway bypass & price manipulation attacks.
    let title: string | null = null;
    let price: number | null = null;
    let itemSlug: string = "";

    // 1. Check Prisma DB
    try {
      if (productType === "EBOOK") {
        const ebook = await prisma.ebook.findFirst({
          where: { OR: [{ id: productId }, { slug: productId }] },
        });
        if (ebook) {
          title = ebook.title;
          price = Number(ebook.price);
          itemSlug = ebook.slug;
        }
      } else {
        const course = await prisma.course.findFirst({
          where: { OR: [{ id: productId }, { slug: productId }] },
        });
        if (course) {
          title = course.title;
          price = Number(course.price);
          itemSlug = course.slug;
        }
      }
    } catch {
      // Prisma DB unavailable, evaluate local dev-store
    }

    // 2. Check local dev-store if not found yet
    if (!title) {
      if (productType === "EBOOK") {
        const devEb = getDevEbookById(productId) || getDevEbookBySlug(productId);
        if (devEb) {
          title = devEb.title;
          price = devEb.price;
          itemSlug = devEb.slug;
        }
      } else {
        const devCs = getDevCourseById(productId) || getDevCourseBySlug(productId);
        if (devCs) {
          title = devCs.title;
          price = devCs.price;
          itemSlug = devCs.slug;
        }
      }
    }

    // 3. Check fallback catalog if not found yet
    if (!title && fallbackCatalog[productId]) {
      const catalogItem = fallbackCatalog[productId];
      title = catalogItem.title;
      price = catalogItem.price;
      itemSlug = catalogItem.slug;
    }

    // If product is still unknown, reject to prevent unauthorized order generation
    if (!title || price === null || price <= 0) {
      return NextResponse.json(
        { error: "Product not found or invalid. Order creation denied." },
        { status: 404 }
      );
    }

    // Check discount coupons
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

    // Free order bypass
    if (finalPrice === 0) {
      const freeId = `free_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      let purchaseId = freeId;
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
            stripePaymentId: freeId,
          },
        });
        purchaseId = purchase.id;
      } catch {
        const devPurchase = createDevPurchase({
          userId,
          productId,
          productType,
          productTitle: title,
          productSlug: itemSlug,
          originalPrice: price,
          discountAmount,
          finalPrice: 0,
          couponCode: couponCode || null,
          paymentStatus: "PAID",
          stripePaymentId: freeId,
        });
        purchaseId = devPurchase.id;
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

    // Try real Razorpay order if gateway is truly configured
    let razorpayOrder: any = null;
    if (isRazorpayConfigured) {
      try {
        const options = {
          amount: Math.round(finalPrice * 100), // in paise
          currency: "INR",
          receipt: `rcpt_${Date.now().toString().slice(-8)}`,
          notes: {
            userId,
            productId,
            productType,
            couponCode: couponCode || "",
          },
        };
        razorpayOrder = await razorpay.orders.create(options);
      } catch (rzpErr: any) {
        console.warn("Real Razorpay API call failed, falling back to simulated order mode:", rzpErr?.message || rzpErr);
        razorpayOrder = null;
      }
    }

    // If Razorpay gateway is not configured or failed:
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
            productId,
            productType,
            originalPrice: price,
            discountAmount,
            finalPrice,
            couponCode: couponCode || null,
            paymentStatus: "PENDING",
            stripePaymentId: simOrderId,
            stripeSessionId: simOrderId,
          },
        });
      } catch {
        createDevPurchase({
          userId,
          productId,
          productType,
          productTitle: title,
          productSlug: itemSlug,
          originalPrice: price,
          discountAmount,
          finalPrice,
          couponCode: couponCode || null,
          paymentStatus: "PENDING",
          stripePaymentId: simOrderId,
          stripeSessionId: simOrderId,
        });
      }

      return NextResponse.json({
        success: true,
        simulated: true,
        orderId: simOrderId,
        amount: Math.round(finalPrice * 100),
        currency: "INR",
        key: "rzp_test_placeholder",
        productName: title,
        description: `TradeGin ${productType === "EBOOK" ? "Trading eBook" : "Video Masterclass"}`,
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
          productId,
          productType,
          originalPrice: price,
          discountAmount,
          finalPrice,
          couponCode: couponCode || null,
          paymentStatus: "PENDING",
          razorpayOrderId: razorpayOrder.id,
          stripePaymentId: razorpayOrder.id,
          stripeSessionId: razorpayOrder.id,
        },
      });
    } catch {
      createDevPurchase({
        userId,
        productId,
        productType,
        productTitle: title,
        productSlug: itemSlug,
        originalPrice: price,
        discountAmount,
        finalPrice,
        couponCode: couponCode || null,
        paymentStatus: "PENDING",
        razorpayOrderId: razorpayOrder.id,
        stripePaymentId: razorpayOrder.id,
        stripeSessionId: razorpayOrder.id,
      });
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
      description: `TradeGin ${productType === "EBOOK" ? "Trading eBook" : "Masterclass Video"}`,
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
