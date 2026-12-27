import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import {
  isWithdrawalsEnabled,
  maskUpiId,
  processAdminWithdrawalAction,
} from "@/lib/services";
import { LedgerType, ReferralStatus, Role, WithdrawalStatus } from "@prisma/client";
import { z } from "zod";
import { calculateAdminWithdrawalSummary } from "@/lib/withdrawal-summary";

const actionSchema = z.object({
  withdrawalId: z.string().min(1),
  action: z.enum([
    "APPROVE",
    "MARK_INITIATED",
    "MARK_PAID",
    "REJECT",
    "FLAG_EXCEPTION",
    "RECONCILE_RELEASE",
  ]),
  reference: z.string().optional(),
  reason: z.string().optional(),
  reconciliationRef: z.string().optional(),
  bankVerifiedFailed: z.boolean().optional(),
});

async function verifyLiveDbAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === Role.ADMIN;
}

export async function GET() {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const isLiveAdmin = await verifyLiveDbAdmin(session.user.id);
    if (!isLiveAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [withdrawals, withdrawalsEnabled, activeAdminCount] = await Promise.all([
      prisma.withdrawal.findMany({
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
        orderBy: { requestedAt: "desc" },
      }),
      isWithdrawalsEnabled(),
      prisma.user.count({ where: { role: Role.ADMIN } }),
    ]);

    const userIds = Array.from(new Set(withdrawals.map((w) => w.userId)));
    const withdrawalIds = withdrawals.map((w) => w.id);

    const [ledgerRows, referralRows, auditLogs] = await Promise.all([
      userIds.length > 0
        ? prisma.earningsLedger.findMany({
            where: { userId: { in: userIds } },
            select: { userId: true, type: true, amount: true },
          })
        : Promise.resolve([]),
      userIds.length > 0
        ? prisma.referral.groupBy({
            by: ["referrerId", "status"],
            where: { referrerId: { in: userIds } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      withdrawalIds.length > 0
        ? prisma.auditLog.findMany({
            where: {
              entityType: "Withdrawal",
              entityId: { in: withdrawalIds },
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ]);

    const actorIds = Array.from(
      new Set(auditLogs.map((l) => l.userId).filter((id): id is string => Boolean(id)))
    );
    const actorUsers =
      actorIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, email: true },
          })
        : [];
    const actorEmailMap = new Map(actorUsers.map((u) => [u.id, u.email]));

    const balanceByUser = new Map<
      string,
      { netBalance: number; totalCredited: number; totalReversed: number }
    >();

    for (const row of ledgerRows) {
      const current = balanceByUser.get(row.userId) ?? {
        netBalance: 0,
        totalCredited: 0,
        totalReversed: 0,
      };
      const amt = Number(row.amount);
      current.netBalance += amt;
      if (row.type === LedgerType.CREDIT) current.totalCredited += amt;
      if (row.type === LedgerType.CREDIT_REVERSAL) current.totalReversed += Math.abs(amt);
      balanceByUser.set(row.userId, current);
    }

    const rewardedReferralsByUser = new Map<string, number>();
    for (const r of referralRows) {
      if (r.status === ReferralStatus.REWARDED) {
        rewardedReferralsByUser.set(r.referrerId, r._count._all);
      }
    }

    const auditsByWithdrawal = new Map<
      string,
      Array<{
        id: string;
        action: string;
        actor: string;
        createdAt: Date;
        metadata: string | null;
      }>
    >();
    for (const log of auditLogs) {
      const list = auditsByWithdrawal.get(log.entityId) ?? [];
      list.push({
        id: log.id,
        action: log.action,
        actor: (log.userId ? actorEmailMap.get(log.userId) : null) || log.userId || "system",
        createdAt: log.createdAt,
        metadata: log.metadata,
      });
      auditsByWithdrawal.set(log.entityId, list);
    }

    const summary = calculateAdminWithdrawalSummary(withdrawals);

    const formatted = withdrawals.map((w) => {
      const stats = balanceByUser.get(w.userId) ?? {
        netBalance: 0,
        totalCredited: 0,
        totalReversed: 0,
      };
      const requiresSettlement =
        w.status === WithdrawalStatus.PENDING ||
        w.status === WithdrawalStatus.APPROVED ||
        w.status === WithdrawalStatus.PROCESSING;
      const itemAudits = auditsByWithdrawal.get(w.id) ?? [];
      const paidAudit = itemAudits.find((log) => log.action === "WITHDRAWAL_MARKED_PAID");

      return {
        id: w.id,
        userId: w.userId,
        user: w.user.name,
        email: w.user.email,
        isSelfRequest: w.userId === session.user.id,
        amount: Number(w.amount),
        upiId: requiresSettlement ? w.upiId : maskUpiId(w.upiId),
        maskedUpiId: maskUpiId(w.upiId),
        status: w.status,
        reference: w.adminNotes || undefined,
        settledBy: w.status === WithdrawalStatus.COMPLETED ? paidAudit?.actor : undefined,
        requestedAt: new Date(w.requestedAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        processedAt: w.processedAt ? new Date(w.processedAt).toLocaleString("en-IN") : undefined,
        completedAt: w.completedAt ? new Date(w.completedAt).toLocaleString("en-IN") : undefined,
        eligibility: {
          currentBalance: Number(stats.netBalance.toFixed(2)),
          totalCredited: Number(stats.totalCredited.toFixed(2)),
          totalReversed: Number(stats.totalReversed.toFixed(2)),
          rewardedReferrals: rewardedReferralsByUser.get(w.userId) ?? 0,
        },
        auditHistory: itemAudits,
      };
    });

    return NextResponse.json(
      {
        success: true,
        withdrawalsEnabled,
        activeAdminCount,
        summary,
        withdrawals: formatted,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("Admin withdrawals fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch withdrawals" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const isLiveAdmin = await verifyLiveDbAdmin(session.user.id);
    if (!isLiveAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action parameters" }, { status: 400 });
    }

    const result = await processAdminWithdrawalAction({
      withdrawalId: parsed.data.withdrawalId,
      adminUserId: session.user.id,
      action: parsed.data.action,
      reference: parsed.data.reference,
      reason: parsed.data.reason,
      reconciliationRef: parsed.data.reconciliationRef,
      bankVerifiedFailed: parsed.data.bankVerifiedFailed,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.statusCode }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: result.message,
        withdrawal: {
          id: result.withdrawal.id,
          status: result.withdrawal.status,
          reference: result.withdrawal.adminNotes || undefined,
          processedAt: result.withdrawal.processedAt,
          completedAt: result.withdrawal.completedAt,
        },
      },
      { status: result.statusCode, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("Admin withdrawal update error:", error);
    return NextResponse.json(
      { error: "Failed to update withdrawal" },
      { status: 500 }
    );
  }
}
