import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { readStorePurchases, readStoreUsers } from "@/lib/dev-store-helpers";

export async function GET(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.toLowerCase().trim();
    const statusFilter = searchParams.get("status")?.toUpperCase().trim();

    try {
      const dbPurchases = await prisma.purchase.findMany({
        include: {
          user: {
            select: { name: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const formatted = dbPurchases.map((p) => {
        return {
          id: p.id,
          customer: p.user?.name || "Customer",
          email: p.user?.email || "customer@tradegin.in",
          product: `${p.productType === "EBOOK" ? "eBook" : p.productType === "STRATEGY" ? "Strategy" : "Masterclass"} (Item #${p.productId})`,
          type: p.productType,
          originalPrice: Number(p.originalPrice),
          discount: Number(p.discountAmount || 0),
          finalPrice: Number(p.finalPrice),
          paymentId: p.razorpayPaymentId || p.stripePaymentId || "N/A",
          orderId: p.razorpayOrderId || p.stripeSessionId || p.id,
          gateway: p.razorpayOrderId ? "RAZORPAY" : "STRIPE",
          date: p.createdAt.toISOString(),
          status: p.paymentStatus,
        };
      });

      let results = formatted;
      if (statusFilter && statusFilter !== "ALL") {
        results = results.filter((o) => o.status === statusFilter);
      }
      if (search) {
        results = results.filter(
          (o) =>
            o.customer?.toLowerCase().includes(search) ||
            o.email?.toLowerCase().includes(search) ||
            o.product?.toLowerCase().includes(search) ||
            o.paymentId?.toLowerCase().includes(search)
        );
      }

      return NextResponse.json({ success: true, orders: results });
    } catch {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load orders." },
          { status: 503 }
        );
      }
      // Fallback to local dev store
      const purchases = readStorePurchases();
      const users = readStoreUsers();
      const userMap = new Map(users.map((u: any) => [u.id, u]));

      const formatted = purchases.map((p: any) => {
        const user = userMap.get(p.userId);
        return {
          id: p.id,
          customer: user?.name || "Customer",
          email: user?.email || "customer@example.com",
          product: p.productTitle || "Trading Guide",
          type: p.productType,
          originalPrice: p.originalPrice,
          discount: p.discountAmount,
          finalPrice: p.finalPrice,
          paymentId: p.razorpayPaymentId || p.stripePaymentId || "N/A",
          orderId: p.razorpayOrderId || p.stripeSessionId || p.id,
          gateway: p.razorpayOrderId ? "RAZORPAY" : "STRIPE",
          date: p.createdAt,
          status: p.paymentStatus,
        };
      });

      let results = formatted;
      if (statusFilter && statusFilter !== "ALL") {
        results = results.filter((o) => o.status === statusFilter);
      }
      if (search) {
        results = results.filter(
          (o) =>
            o.customer?.toLowerCase().includes(search) ||
            o.email?.toLowerCase().includes(search) ||
            o.product?.toLowerCase().includes(search) ||
            o.paymentId?.toLowerCase().includes(search)
        );
      }

      return NextResponse.json({ success: true, orders: results });
    }
  } catch (error) {
    console.error("Admin orders fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}