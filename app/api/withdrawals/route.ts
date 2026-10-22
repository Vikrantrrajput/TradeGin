import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requestWithdrawal, getUserAvailableBalance, getSettingNumber } from "@/lib/services";
import { z } from "zod";

const withdrawalRequestSchema = z.object({
  amount: z.number().positive(),
  upiId: z.string().regex(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/, "Invalid UPI ID"),
});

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
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = withdrawalRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid withdrawal request" },
        { status: 400 }
      );
    }

    const { amount, upiId } = parsed.data;
    const userId = session.user.id;

    try {
      const result = await requestWithdrawal(userId, amount, upiId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        message: "Withdrawal request submitted successfully",
        withdrawal: result.withdrawal,
      });

    } catch (dbError) {
      console.error("Withdrawal request failed:", dbError);

      return NextResponse.json(
        {
          success: false,
          error:
            "Unable to process your withdrawal right now. No withdrawal confirmation was received. Please try again later.",
        },
        { status: 503 }
      );
    }

  } catch (error) {
    console.error("Create withdrawal error:", error);
    return NextResponse.json({ error: "Unable to process withdrawal request" }, { status: 500 });
  }
}
