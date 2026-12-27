import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { readStoreUsers, readStorePurchases } from "@/lib/dev-store-helpers";
import { reconcilePendingReferrals } from "@/lib/services";
import { LedgerType, Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { z } from "zod";

const adjustRewardSchema = z.object({
  userId: z.string().min(1),
  amount: z.number().int().refine((v) => v !== 0, "Adjustment amount cannot be zero"),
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
          referredUser: {
            select: {
              id: true,
              name: true,
              email: true,
              purchases: {
                where: { paymentStatus: "PAID" },
                select: { id: true, productType: true, productId: true, finalPrice: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
          purchase: true,
        },
        orderBy: { createdAt: "desc" },
      });

      const productIds = Array.from(
        new Set(
          dbReferrals
            .map((r) => r.purchase?.productId || r.referredUser.purchases[0]?.productId)
            .filter((v): v is string => Boolean(v))
        )
      );
      const [ebooks, strategies, courses] = productIds.length
        ? await Promise.all([
            prisma.ebook.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true } }),
            prisma.strategy.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true } }),
            prisma.course.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true } }),
          ])
        : [[], [], []];
      const titleMap = new Map<string, string>();
      for (const item of [...ebooks, ...strategies, ...courses]) {
        titleMap.set(item.id, item.title);
      }

      const formatted = dbReferrals.map((r) => {
        const linkedPurchase = r.purchase || r.referredUser.purchases[0] || null;
        const typeLabel =
          linkedPurchase?.productType === "EBOOK"
            ? "eBook"
            : linkedPurchase?.productType === "STRATEGY"
            ? "Strategy"
            : "Course";
        const productTitle = linkedPurchase
          ? `${typeLabel}: ${titleMap.get(linkedPurchase.productId) || `#${linkedPurchase.productId}`}`
          : "Pending Enrollment";

        const status =
          r.status === "REWARDED"
            ? "CREDITED"
            : r.status === "REVERSED"
            ? "REVERSED"
            : r.status === "INELIGIBLE"
            ? "INELIGIBLE"
            : "PENDING_PURCHASE";

        return {
          id: r.id,
          referrerName: r.referrer.name,
          referrerEmail: r.referrer.email,
          referrerCode: r.referrer.referralCode,
          referredUserName: r.referredUser.name,
          referredUserEmail: r.referredUser.email,
          product: productTitle,
          purchaseAmount: linkedPurchase ? Number(linkedPurchase.finalPrice) : 0,
          rewardAmount: Number(r.rewardAmount),
          hasPaidPurchase: Boolean(r.purchase || r.referredUser.purchases.length > 0),
          status,
          date: r.createdAt.toISOString(),
        };
      });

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
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const body = await req.json();
    const parsed = adjustRewardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid adjustment request" }, { status: 400 });
    }

    const { userId, amount, reason } = parsed.data;
    const signedAmount = amount >= 0 ? Math.abs(amount) : -Math.abs(amount);
    const cleanReason = reason.trim();

    try {
      const txResult = await prisma.$transaction(
        async (tx) => {
          const targetUser = await tx.user.findUnique({
            where: { id: userId },
            select: { id: true },
          });
          if (!targetUser) {
            return { ok: false as const, status: 404, error: "Target user not found." };
          }

          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

          if (signedAmount < 0) {
            const agg = await tx.earningsLedger.aggregate({
              where: { userId },
              _sum: { amount: true },
            });
            const currentBalance = Number(agg._sum.amount ?? 0);
            if (currentBalance + signedAmount < 0) {
              return {
                ok: false as const,
                status: 400,
                error: `Negative adjustment of ₹${Math.abs(signedAmount)} exceeds user's available ledger balance (₹${Math.max(0, currentBalance)}).`,
              };
            }
          }

          const refId = `ADMIN_${Date.now()}_${userId.slice(-6)}`;
          const entry = await tx.earningsLedger.create({
            data: {
              userId,
              amount: new Decimal(signedAmount),
              type: signedAmount >= 0 ? LedgerType.CREDIT : LedgerType.DEBIT,
              description: `ADMIN_ADJUSTMENT: ${cleanReason}`,
              referenceId: refId,
            },
          });

          await tx.auditLog.create({
            data: {
              userId: session.user.id,
              action: "ADMIN_LEDGER_ADJUSTMENT",
              entityType: "EarningsLedger",
              entityId: entry.id,
              metadata: JSON.stringify({
                targetUserId: userId,
                amount: signedAmount,
                type: entry.type,
                reason: cleanReason,
              }),
            },
          });

          return { ok: true as const };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
      );

      if (!txResult.ok) {
        return NextResponse.json({ error: txResult.error }, { status: txResult.status });
      }

      return NextResponse.json({
        success: true,
        message: `Audited ledger adjustment of ₹${amount} recorded successfully.`,
      });
    } catch (dbErr) {
      console.error("Failed to record referral adjustment:", dbErr);
      return NextResponse.json(
        { error: "Database unavailable to record ledger adjustment." },
        { status: 503 }
      );
    }
  } catch (error) {
    console.error("Referral adjustment error:", error);
    return NextResponse.json({ error: "Failed to record adjustment" }, { status: 500 });
  }
}

export async function PATCH() {
  try {
    const { session, error } = await requireAdmin();
    if (error) return error;

    const result = await reconcilePendingReferrals();
    await prisma.auditLog
      .create({
        data: {
          userId: session?.user?.id,
          action: "ADMIN_REFERRAL_RECONCILE",
          entityType: "Referral",
          entityId: "batch",
          metadata: JSON.stringify(result),
        },
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      ...result,
      message: `Scanned ${result.scanned} paid referral candidate(s); reconciled ${result.reconciled} missing commission(s).`,
    });
  } catch (error) {
    console.error("Referral reconciliation error:", error);
    return NextResponse.json(
      { error: "Failed to reconcile pending referrals" },
      { status: 500 }
    );
  }
}