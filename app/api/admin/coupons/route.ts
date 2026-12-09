import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { readStoreCoupons, writeStoreRaw, readStoreRaw } from "@/lib/dev-store-helpers";
import { z } from "zod";

const createCouponSchema = z.object({
  code: z.string().min(3).max(30),
  discountType: z.enum(["FIXED", "PERCENTAGE"]),
  discountValue: z.number().positive(),
  minOrderValue: z.number().nonnegative().optional().default(0),
  usageLimit: z.number().int().positive().optional().default(100),
  perUserLimit: z.number().int().positive().optional().default(1),
  maxDiscountAmount: z.number().positive().optional().nullable(),
  startsAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

const patchCouponSchema = z.object({
  id: z.string().min(1),
  active: z.boolean().optional(),
});

export async function GET() {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    try {
      const dbCoupons = await prisma.coupon.findMany({
        orderBy: { createdAt: "desc" },
      });
      return NextResponse.json({ success: true, coupons: dbCoupons });
    } catch (dbErr) {
      if (process.env.NODE_ENV === "production") {
        console.error("Admin coupons DB fetch error:", dbErr);
        return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
      }
      const coupons = readStoreCoupons();
      return NextResponse.json({ success: true, coupons });
    }
  } catch (error) {
    console.error("Admin coupons fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = createCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid coupon data" }, { status: 400 });
    }

    const {
      code,
      discountType,
      discountValue,
      minOrderValue,
      usageLimit,
      perUserLimit,
      maxDiscountAmount,
      startsAt,
      expiresAt,
    } = parsed.data;
    const normalizedCode = code.toUpperCase().trim();

    try {
      const newCoupon = await prisma.coupon.create({
        data: {
          code: normalizedCode,
          discountType,
          discountValue,
          minOrderValue,
          usageLimit,
          usageCount: 0,
          perUserLimit: perUserLimit || 1,
          maxDiscountAmount: maxDiscountAmount ? maxDiscountAmount : null,
          startsAt: startsAt ? new Date(startsAt) : null,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          active: true,
        },
      });
      return NextResponse.json({ success: true, coupon: newCoupon });
    } catch (dbErr: any) {
      if (dbErr?.code === "P2002") {
        return NextResponse.json({ error: "A coupon with this code already exists" }, { status: 409 });
      }
      if (process.env.NODE_ENV === "production") {
        console.error("Admin coupon create DB error:", dbErr);
        return NextResponse.json({ error: "Database unavailable to create coupon" }, { status: 503 });
      }
      // Dev store write (non-production only)
      const store = readStoreRaw();
      if (!Array.isArray(store.coupons)) store.coupons = readStoreCoupons();

      const newCoupon = {
        id: `cp-${Date.now()}`,
        code: normalizedCode,
        discountType,
        discountValue,
        minOrderValue,
        usageLimit,
        usageCount: 0,
        perUserLimit: perUserLimit || 1,
        maxDiscountAmount: maxDiscountAmount || null,
        startsAt: startsAt || null,
        expiresAt: expiresAt || null,
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.coupons.unshift(newCoupon);
      writeStoreRaw(store);

      return NextResponse.json({ success: true, coupon: newCoupon });
    }
  } catch (error) {
    console.error("Admin coupon create error:", error);
    return NextResponse.json({ error: "Failed to create coupon" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = patchCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid patch payload" }, { status: 400 });
    }

    const { id, active } = parsed.data;

    try {
      const updated = await prisma.coupon.update({
        where: { id },
        data: { ...(typeof active === "boolean" ? { active } : {}) },
      });
      return NextResponse.json({ success: true, coupon: updated });
    } catch (dbErr) {
      if (process.env.NODE_ENV === "production") {
        console.error("Admin coupon patch DB error:", dbErr);
        return NextResponse.json({ error: "Database unavailable to update coupon" }, { status: 503 });
      }
      const store = readStoreRaw();
      if (!Array.isArray(store.coupons)) store.coupons = readStoreCoupons();
      const idx = store.coupons.findIndex((c: any) => c.id === id);
      if (idx !== -1 && typeof active === "boolean") {
        store.coupons[idx].active = active;
        writeStoreRaw(store);
      }
      return NextResponse.json({ success: true });
    }
  } catch (error) {
    console.error("Admin coupon patch error:", error);
    return NextResponse.json({ error: "Failed to update coupon" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Coupon ID required" }, { status: 400 });

    try {
      await prisma.coupon.delete({ where: { id } });
      return NextResponse.json({ success: true });
    } catch (dbErr) {
      if (process.env.NODE_ENV === "production") {
        console.error("Admin coupon delete DB error:", dbErr);
        return NextResponse.json({ error: "Database unavailable or coupon has linked purchases" }, { status: 503 });
      }
      const store = readStoreRaw();
      if (Array.isArray(store.coupons)) {
        store.coupons = store.coupons.filter((c: any) => c.id !== id);
        writeStoreRaw(store);
      }
      return NextResponse.json({ success: true });
    }
  } catch (error) {
    console.error("Admin coupon delete error:", error);
    return NextResponse.json({ error: "Failed to delete coupon" }, { status: 500 });
  }
}