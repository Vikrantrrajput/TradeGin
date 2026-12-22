import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    const purchases = await prisma.purchase.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        coupon: true,
        refunds: true,
      },
    });

    // Resolve product details in bulk
    const ebookIds = purchases.filter((p) => p.productType === "EBOOK").map((p) => p.productId);
    const courseIds = purchases.filter((p) => p.productType === "COURSE").map((p) => p.productId);
    const strategyIds = purchases.filter((p) => p.productType === "STRATEGY").map((p) => p.productId);

    const [ebooks, courses, strategies] = await Promise.all([
      prisma.ebook.findMany({
        where: { id: { in: ebookIds } },
        select: { id: true, title: true, slug: true, coverImage: true },
      }),
      prisma.course.findMany({
        where: { id: { in: courseIds } },
        select: { id: true, title: true, slug: true, thumbnail: true },
      }),
      prisma.strategy.findMany({
        where: { id: { in: strategyIds } },
        select: { id: true, title: true, slug: true, coverImage: true },
      }),
    ]);

    const ebookMap = new Map(ebooks.map((e) => [e.id, e]));
    const courseMap = new Map(courses.map((c) => [c.id, c]));
    const strategyMap = new Map(strategies.map((s) => [s.id, s]));

    const orders = purchases.map((p) => {
      let productTitle = "Trading Digital Asset";
      let productSlug = "";
      let productThumbnail: string | null = null;

      if (p.productType === "EBOOK") {
        const item = ebookMap.get(p.productId);
        if (item) {
          productTitle = item.title;
          productSlug = item.slug;
          productThumbnail = item.coverImage;
        }
      } else if (p.productType === "STRATEGY") {
        const item = strategyMap.get(p.productId);
        if (item) {
          productTitle = item.title;
          productSlug = item.slug;
          productThumbnail = item.coverImage;
        }
      } else if (p.productType === "COURSE") {
        const item = courseMap.get(p.productId);
        if (item) {
          productTitle = item.title;
          productSlug = item.slug;
          productThumbnail = item.thumbnail;
        }
      }

      return {
        id: p.id,
        productId: p.productId,
        productType: p.productType,
        productTitle,
        productSlug,
        productThumbnail,
        originalPrice: Number(p.originalPrice),
        discountAmount: Number(p.discountAmount),
        finalPrice: Number(p.finalPrice),
        refundedAmount: Number(p.refundedAmount),
        couponCode: p.couponCode,
        paymentStatus: p.paymentStatus,
        razorpayPaymentId: p.razorpayPaymentId || p.stripePaymentId || null,
        razorpayOrderId: p.razorpayOrderId || null,
        createdAt: p.createdAt.toISOString(),
        refundedAt: p.refundedAt ? p.refundedAt.toISOString() : null,
      };
    });

    return NextResponse.json({ success: true, orders }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: any) {
    console.error("User orders fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to load orders" }, { status: 500 });
  }
}

