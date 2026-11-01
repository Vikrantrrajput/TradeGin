import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAvailableBalance, getSettingNumber } from "@/lib/services";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    try {
      const [balance, minWithdrawal, withdrawals] = await Promise.all([
        getUserAvailableBalance(userId),
        getSettingNumber("min_withdrawal_amount", 500),
        prisma.withdrawal.findMany({
          where: { userId },
          orderBy: { requestedAt: "desc" },
        }),
      ]);

      return NextResponse.json({
        success: true,
        balance,
        minWithdrawal,
        withdrawals,
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load wallet balance." },
          { status: 503 }
        );
      }
      return NextResponse.json({
        success: true,
        balance: 0,
        minWithdrawal: 500,
        withdrawals: [],
      });
    }
  } catch (error) {
    console.error("Fetch withdrawals error:", error);
    return NextResponse.json({ error: "Failed to load withdrawal data" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Phase 1 Controlled Launch: Withdrawal initiation is disabled server-side.
  // Referral earnings and historical ledger records remain fully intact.
  return NextResponse.json(
    {
      error: "Withdrawals will be enabled after the payout system is launched.",
      code: "WITHDRAWALS_DISABLED_PHASE_1",
    },
    { status: 403 }
  );
}
