import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  getUserAvailableBalance,
  getSettingNumber,
  isWithdrawalsEnabled,
  requestWithdrawal,
  maskUpiId,
} from "@/lib/services";
import { withdrawalSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { WithdrawalStatus } from "@prisma/client";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    try {
      const [rawBalance, minWithdrawal, withdrawalsEnabled, withdrawals] = await Promise.all([
        getUserAvailableBalance(userId),
        getSettingNumber("min_withdrawal_amount", 500),
        isWithdrawalsEnabled(),
        prisma.withdrawal.findMany({
          where: { userId },
          orderBy: { requestedAt: "desc" },
        }),
      ]);

      const pendingStatuses = new Set<WithdrawalStatus>([
        WithdrawalStatus.PENDING,
        WithdrawalStatus.APPROVED,
        WithdrawalStatus.PROCESSING,
      ]);

      const pendingTotal = withdrawals
        .filter((w) => pendingStatuses.has(w.status))
        .reduce((sum, w) => sum + Number(w.amount), 0);

      const completedTotal = withdrawals
        .filter((w) => w.status === WithdrawalStatus.COMPLETED)
        .reduce((sum, w) => sum + Number(w.amount), 0);

      const sanitizedWithdrawals = withdrawals.map((w) => ({
        id: w.id,
        amount: Number(w.amount),
        upiId: maskUpiId(w.upiId),
        status: w.status,
        reference: w.adminNotes || null,
        requestedAt: w.requestedAt,
        processedAt: w.processedAt,
        completedAt: w.completedAt,
      }));

      return NextResponse.json(
        {
          success: true,
          balance: Math.max(0, rawBalance),
          deficit: rawBalance < 0 ? Math.abs(rawBalance) : 0,
          minWithdrawal,
          withdrawalsEnabled,
          pendingTotal,
          completedTotal,
          withdrawals: sanitizedWithdrawals,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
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
        deficit: 0,
        minWithdrawal: 500,
        withdrawalsEnabled: false,
        pendingTotal: 0,
        completedTotal: 0,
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

    const clientIp = getClientIp(req);
    const rl = await checkRateLimit(`withdraw-request:${session.user.id}:${clientIp}`, {
      limit: 10,
      windowMs: 60000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many withdrawal requests. Please wait a moment before trying again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const enabled = await isWithdrawalsEnabled();
    if (!enabled) {
      return NextResponse.json(
        {
          error: "Withdrawals coming soon. Stay tuned!",
          code: "WITHDRAWALS_COMING_SOON",
        },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const parsed = withdrawalSchema.safeParse(body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || "Invalid withdrawal parameters";
      return NextResponse.json({ error: firstErr, code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const result = await requestWithdrawal(
      session.user.id,
      parsed.data.amount,
      parsed.data.upiId
    );

    if (!result.success) {
      const status = result.code === "DUPLICATE_ACTIVE_WITHDRAWAL" ? 409 : 400;
      return NextResponse.json(
        { error: result.error, code: result.code || "WITHDRAWAL_REJECTED" },
        { status }
      );
    }

    const updatedRawBalance = await getUserAvailableBalance(session.user.id);

    return NextResponse.json(
      {
        success: true,
        message: "Withdrawal request submitted for administrator review.",
        balance: Math.max(0, updatedRawBalance),
        withdrawal: {
          id: result.withdrawal.id,
          amount: Number(result.withdrawal.amount),
          upiId: maskUpiId(result.withdrawal.upiId),
          status: result.withdrawal.status,
          requestedAt: result.withdrawal.requestedAt,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Create withdrawal error:", error);
    return NextResponse.json({ error: "Failed to process withdrawal request" }, { status: 500 });
  }
}
