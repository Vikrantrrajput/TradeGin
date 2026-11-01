import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { z } from "zod";

const validateSchema = z.object({
  code: z.string().min(1),
  orderAmount: z.number().positive(),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`coupon_validate:${clientIp}`, { limit: 15, windowMs: 60000, failClosed: true });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many coupon validation attempts. Please wait a minute." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = validateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid coupon request" }, { status: 400 });
    }

    const { code, orderAmount } = parsed.data;
    const normalizedCode = code.toUpperCase().trim();

    const session = await auth();
    const userId = session?.user?.id;

    // Check database
    try {
      const coupon = await prisma.coupon.findUnique({
        where: { code: normalizedCode },
      });

      if (!coupon || !coupon.active) {
        return NextResponse.json({ error: "Invalid or inactive coupon code" }, { status: 400 });
      }

      if (coupon.startsAt && new Date(coupon.startsAt) > new Date()) {
        return NextResponse.json({ error: "Coupon is not yet active" }, { status: 400 });
      }

      if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
        return NextResponse.json({ error: "Coupon has expired" }, { status: 400 });
      }

      if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
        return NextResponse.json({ error: "Coupon usage limit reached" }, { status: 400 });
      }

      if (coupon.minOrderValue && orderAmount < Number(coupon.minOrderValue)) {
        return NextResponse.json(
          { error: `Minimum order amount of ₹${coupon.minOrderValue} required for this coupon` },
          { status: 400 }
        );
      }

      // Check per-user redemption if user is authenticated
      if (userId) {
        const userUsageCount = await prisma.couponUsage.count({
          where: { couponId: coupon.id, userId },
        });
        if (userUsageCount >= (coupon.perUserLimit || 1)) {
          return NextResponse.json(
            { error: "You have already reached the maximum redemption limit for this coupon code" },
            { status: 400 }
          );
        }
      }

      let discountAmount = 0;
      if (coupon.discountType === "PERCENTAGE") {
        discountAmount = (orderAmount * Number(coupon.discountValue)) / 100;
        if (coupon.maxDiscountAmount) {
          discountAmount = Math.min(discountAmount, Number(coupon.maxDiscountAmount));
        }
      } else {
        discountAmount = Number(coupon.discountValue);
      }

      discountAmount = Math.min(orderAmount, discountAmount);
      const finalPrice = Math.max(0, orderAmount - discountAmount);

      return NextResponse.json({
        success: true,
        code: coupon.code,
        discountAmount: Math.round(discountAmount),
        finalPrice: Math.round(finalPrice),
      });
    } catch (dbErr) {
      console.error("Database error querying coupon:", dbErr);
      return NextResponse.json({ error: "Coupon service temporarily unavailable" }, { status: 503 });
    }
  } catch (error) {
    console.error("Coupon validation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
