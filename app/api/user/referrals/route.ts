import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getReferralSettings, getUserAvailableBalance } from "@/lib/services";
import {
  calculateCustomerWithdrawalSummary,
  summarizeAdminWithdrawalBuckets,
} from "@/lib/withdrawal-summary";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    try {
      const [currentUser, referrals, ledgerEntries, rawAvailableBalance, creditAgg, reversalAgg, refSettings, withdrawalGroups] = await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: { referralCode: true },
        }),
        prisma.referral.findMany({
          where: { referrerId: userId },
          include: {
            referredUser: {
              select: {
                name: true,
                email: true,
                createdAt: true,
                purchases: {
                  where: { paymentStatus: "PAID" },
                  select: { id: true },
                  take: 1,
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.earningsLedger.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        getUserAvailableBalance(userId),
        prisma.earningsLedger.aggregate({
          where: { userId, type: "CREDIT" },
          _sum: { amount: true },
        }),
        prisma.earningsLedger.aggregate({
          where: { userId, type: "CREDIT_REVERSAL" },
          _sum: { amount: true },
        }),
        getReferralSettings(),
        prisma.withdrawal.groupBy({
          by: ["status"],
          where: { userId },
          _count: { _all: true },
          _sum: { amount: true },
        }),
      ]);

      const grossEarned = Number(creditAgg._sum.amount ?? 0);
      const reversedTotal = Math.abs(Number(reversalAgg._sum.amount ?? 0));
      const totalEarned = Math.max(0, Number((grossEarned - reversedTotal).toFixed(2)));
      const withdrawalBuckets = summarizeAdminWithdrawalBuckets(
        withdrawalGroups.map((g) => ({
          status: g.status,
          count: g._count._all,
          amount: g._sum.amount ?? 0,
        }))
      );
      const withdrawalSummary = calculateCustomerWithdrawalSummary({
        rawLedgerBalance: rawAvailableBalance,
        pendingTotal: withdrawalBuckets.remainingToBePaid,
        completedTotal: withdrawalBuckets.totalPaid,
      });
      const availableBalance = withdrawalSummary.availableBalance;
      const deficit = withdrawalSummary.deficit;
      const converted = referrals.filter((r) => r.status === "REWARDED").length;
      const pending = referrals.filter((r) => r.status === "PENDING").length;

      return NextResponse.json({
        success: true,
        referralCode: currentUser?.referralCode || "",
        referrals: referrals.map((r) => {
          const hasPaidPurchase = Boolean(r.purchaseId || r.referredUser.purchases.length > 0);
          return {
            id: r.id,
            name: r.referredUser.name,
            email: r.referredUser.email
              ? r.referredUser.email.replace(/(.{2}).+(@.+)/, "$1***$2")
              : "—",
            joined: r.referredUser.createdAt
              ? new Date(r.referredUser.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : "—",
            status: r.status,
            hasPaidPurchase,
            reward:
              r.status === "REWARDED"
                ? "₹" + Number(r.rewardAmount)
                : r.status === "REVERSED"
                ? "Reversed"
                : r.status === "INELIGIBLE"
                ? "Ineligible (₹0)"
                : hasPaidPurchase
                ? "Processing"
                : "Pending purchase",
          };
        }),
        ledger: ledgerEntries.map((e) => ({
          id: e.id,
          description: e.description,
          amount: Number(e.amount),
          type: e.type,
          date: new Date(e.createdAt).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
        })),
        stats: {
          totalEarned,
          availableBalance,
          deficit,
          totalPaid: withdrawalSummary.totalPaid,
          pendingWithdrawalTotal: withdrawalSummary.withdrawalInProgress,
          withdrawalInProgress: withdrawalSummary.withdrawalInProgress,
          remainingToBePaid: withdrawalSummary.remainingToBePaid,
          minWithdrawal: refSettings.minWithdrawal,
          commissionPercent: refSettings.commissionPercent,
          converted,
          pending,
          total: referrals.length,
          conversionRate:
            referrals.length > 0
              ? Math.round((converted / referrals.length) * 100)
              : 0,
        },
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (dbError) {
      console.warn("DB offline for referrals GET:", dbError);
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load referral data." },
          { status: 503 }
        );
      }
      return NextResponse.json({
        success: true,
        referrals: [],
        ledger: [],
        stats: { totalEarned: 0, availableBalance: 0, converted: 0, pending: 0, total: 0, conversionRate: 0 },
      });
    }
  } catch (error) {
    console.error("Referrals fetch error:", error);
    return NextResponse.json({ error: "Failed to load referral data" }, { status: 500 });
  }
}
