import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { creditEarnings, createNotification } from "@/lib/services";
import { NotificationType, WithdrawalStatus } from "@prisma/client";
import { z } from "zod";

const actionSchema = z.object({
  withdrawalId: z.string(),
  action: z.enum(["APPROVE", "REJECT"]),
  reference: z.string().optional(),
  reason: z.string().optional(),
});

export async function GET() {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const withdrawals = await prisma.withdrawal.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { requestedAt: "desc" },
    });

    const formatted = withdrawals.map((w) => ({
      id: w.id,
      user: w.user.name,
      email: w.user.email,
      amount: Number(w.amount),
      upiId: w.upiId,
      status: w.status,
      reference: w.adminNotes || undefined,
      requestedAt: new Date(w.requestedAt).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      completedAt: w.completedAt
        ? new Date(w.completedAt).toLocaleString("en-IN")
        : undefined,
    }));

    return NextResponse.json({ success: true, withdrawals: formatted });
  } catch (error: any) {
    console.error("Admin withdrawals fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch withdrawals" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action parameters" }, { status: 400 });
    }

    const { withdrawalId, action, reference, reason } = parsed.data;

    const withdrawal = await prisma.withdrawal.findUnique({
      where: { id: withdrawalId },
      include: { user: true },
    });

    if (!withdrawal) {
      return NextResponse.json({ error: "Withdrawal request not found" }, { status: 404 });
    }

    if (withdrawal.status !== WithdrawalStatus.PENDING && withdrawal.status !== WithdrawalStatus.PROCESSING) {
      return NextResponse.json(
        { error: `Withdrawal has already been marked as ${withdrawal.status}` },
        { status: 400 }
      );
    }

    if (action === "APPROVE") {
      const refNote = reference?.trim() || `UPI/${Date.now()}`;
      const updated = await prisma.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: WithdrawalStatus.COMPLETED,
          completedAt: new Date(),
          adminNotes: refNote,
        },
      });

      // Notify the user of payout completion
      try {
        await createNotification({
          userId: withdrawal.userId,
          title: "Withdrawal Paid Out! 💸",
          message: `Your referral payout of ₹${Number(withdrawal.amount)} has been sent to your UPI ID (${withdrawal.upiId}). Reference: ${refNote}`,
          type: NotificationType.WITHDRAWAL,
        });
      } catch {}

      return NextResponse.json({
        success: true,
        message: "Withdrawal approved and marked completed",
        withdrawal: updated,
      });
    } else {
      const rejectReason = reason?.trim() || "Rejected by administrator";

      // 1. Update status to REJECTED
      const updated = await prisma.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: WithdrawalStatus.REJECTED,
          adminNotes: rejectReason,
        },
      });

      // 2. Refund balance back to user's ledger
      await creditEarnings(
        withdrawal.userId,
        Number(withdrawal.amount),
        `Refund: Withdrawal request rejected (${rejectReason})`,
        withdrawalId
      );

      // 3. Notify the user
      try {
        await createNotification({
          userId: withdrawal.userId,
          title: "Withdrawal Request Rejected",
          message: `Your withdrawal request of ₹${Number(withdrawal.amount)} was rejected: "${rejectReason}". Funds have been credited back to your TradeGin wallet.`,
          type: NotificationType.WITHDRAWAL,
        });
      } catch {}

      return NextResponse.json({
        success: true,
        message: "Withdrawal rejected and funds refunded to user wallet",
        withdrawal: updated,
      });
    }
  } catch (error: any) {
    console.error("Admin withdrawal update error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to update withdrawal" },
      { status: 500 }
    );
  }
}
