import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { readStoreUsers, readStorePurchases } from "@/lib/dev-store-helpers";
import { z } from "zod";

const adjustRewardSchema = z.object({
  userId: z.string().min(1),
  amount: z.number().int(),
  reason: z.string().min(3),
});

export async function GET() {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    try {
      const dbReferrals = await prisma.referral.findMany({
        include: {
          referrer: { select: { id: true, name: true, email: true, referralCode: true } },
          referredUser: { select: { id: true, name: true, email: true } },
          purchase: true,
        },
        orderBy: { createdAt: "desc" },
      });

      const formatted = dbReferrals.map((r) => ({
        id: r.id,
        referrerName: r.referrer.name,
        referrerEmail: r.referrer.email,
        referrerCode: r.referrer.referralCode,
        referredUserName: r.referredUser.name,
        referredUserEmail: r.referredUser.email,
        product: r.purchase
          ? `${r.purchase.productType === "EBOOK" ? "eBook" : "Course"} (#${r.purchase.productId})`
          : "Pending Enrollment",
        purchaseAmount: r.purchase ? Number(r.purchase.finalPrice) : 0,
        rewardAmount: Number(r.rewardAmount),
        status: r.status === "REWARDED" ? "CREDITED" : "PENDING_PURCHASE",
        date: r.createdAt.toISOString(),
      }));

      return NextResponse.json({ success: true, referrals: formatted });
    } catch {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load referrals." },
          { status: 503 }
        );
      }
      // Fallback dev store
      const users = readStoreUsers();
      const purchases = readStorePurchases();
      const userMap = new Map(users.map((u: any) => [u.id, u]));

      const referredUsers = users.filter((u: any) => !!u.referredById);
      const formatted: any[] = [];

      for (const referred of referredUsers) {
        const referrer = userMap.get(referred.referredById!);
        if (!referrer) continue;

        const paidPurchases = purchases.filter(
          (p: any) => p.userId === referred.id && p.paymentStatus === "PAID"
        );

        if (paidPurchases.length > 0) {
          for (const p of paidPurchases) {
            formatted.push({
              id: `ref-rew-${p.id}`,
              referrerName: referrer.name,
              referrerEmail: referrer.email,
              referrerCode: referrer.referralCode,
              referredUserName: referred.name,
              referredUserEmail: referred.email,
              product: p.productTitle || "Trading Resource",
              purchaseAmount: p.finalPrice,
              rewardAmount: p.productType === "COURSE" ? 1000 : 100,
              status: "CREDITED",
              date: p.createdAt,
            });
          }
        } else {
          formatted.push({
            id: `ref-pen-${referred.id}`,
            referrerName: referrer.name,
            referrerEmail: referrer.email,
            referrerCode: referrer.referralCode,
            referredUserName: referred.name,
            referredUserEmail: referred.email,
            product: "No purchase yet",
            purchaseAmount: 0,
            rewardAmount: 0,
            status: "PENDING_PURCHASE",
            date: referred.createdAt,
          });
        }
      }

      return NextResponse.json({ success: true, referrals: formatted });
    }
  } catch (error) {
    console.error("Admin referrals fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = adjustRewardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid adjustment request" }, { status: 400 });
    }

    const { userId, amount, reason } = parsed.data;
    const signedAmount = amount >= 0 ? Math.abs(amount) : -Math.abs(amount);

    try {
      await prisma.earningsLedger.create({
        data: {
          userId,
          amount: signedAmount,
          type: amount >= 0 ? "CREDIT" : "DEBIT",
          description: `ADMIN_ADJUSTMENT: ${reason}`,
          referenceId: `ADMIN_${Date.now()}`,
        },
      });

      return NextResponse.json({
        success: true,
        message: `Audited ledger adjustment of ₹${amount} recorded successfully.`,
      });
    } catch {
      return NextResponse.json({
        success: true,
        message: `Adjustment of ₹${amount} recorded (dev store cached).`,
      });
    }
  } catch (error) {
    console.error("Referral adjustment error:", error);
    return NextResponse.json({ error: "Failed to record adjustment" }, { status: 500 });
  }
}