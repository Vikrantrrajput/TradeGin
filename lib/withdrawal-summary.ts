import { prisma } from "@/lib/db";
import { WithdrawalStatus } from "@prisma/client";

export const OUTSTANDING_WITHDRAWAL_STATUSES: readonly WithdrawalStatus[] = [
  WithdrawalStatus.PENDING,
  WithdrawalStatus.APPROVED,
  WithdrawalStatus.PROCESSING,
];

export interface AdminWithdrawalSummary {
  pendingCount: number;
  pendingAmount: number;
  approvedCount: number;
  approvedAmount: number;
  processingCount: number;
  processingAmount: number;
  completedCount: number;
  totalPaid: number;
  rejectedCount: number;
  rejectedAmount: number;
  outstandingCount: number;
  remainingToBePaid: number;
}

export interface CustomerWithdrawalSummary {
  availableBalance: number;
  deficit: number;
  withdrawalInProgress: number;
  totalPaid: number;
  remainingToBePaid: number;
}

function toPaise(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "number" ? value : Number(String(value));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatCurrencyInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function summarizeAdminWithdrawalBuckets(
  buckets: Array<{ status: WithdrawalStatus; count: number; amount: unknown }>
): AdminWithdrawalSummary {
  let pendingCount = 0;
  let pendingPaise = 0;
  let approvedCount = 0;
  let approvedPaise = 0;
  let processingCount = 0;
  let processingPaise = 0;
  let completedCount = 0;
  let completedPaise = 0;
  let rejectedCount = 0;
  let rejectedPaise = 0;

  for (const bucket of buckets) {
    const count = Number.isFinite(bucket.count) ? bucket.count : 0;
    const paise = toPaise(bucket.amount);
    switch (bucket.status) {
      case WithdrawalStatus.PENDING:
        pendingCount += count;
        pendingPaise += paise;
        break;
      case WithdrawalStatus.APPROVED:
        approvedCount += count;
        approvedPaise += paise;
        break;
      case WithdrawalStatus.PROCESSING:
        processingCount += count;
        processingPaise += paise;
        break;
      case WithdrawalStatus.COMPLETED:
        completedCount += count;
        completedPaise += paise;
        break;
      case WithdrawalStatus.REJECTED:
        rejectedCount += count;
        rejectedPaise += paise;
        break;
    }
  }

  return {
    pendingCount,
    pendingAmount: fromPaise(pendingPaise),
    approvedCount,
    approvedAmount: fromPaise(approvedPaise),
    processingCount,
    processingAmount: fromPaise(processingPaise),
    completedCount,
    totalPaid: fromPaise(completedPaise),
    rejectedCount,
    rejectedAmount: fromPaise(rejectedPaise),
    outstandingCount: pendingCount + approvedCount + processingCount,
    remainingToBePaid: fromPaise(pendingPaise + approvedPaise + processingPaise),
  };
}

export function calculateAdminWithdrawalSummary(
  withdrawals: Array<{ status: WithdrawalStatus; amount: unknown }>
): AdminWithdrawalSummary {
  return summarizeAdminWithdrawalBuckets(
    withdrawals.map((w) => ({
      status: w.status,
      count: 1,
      amount: w.amount,
    }))
  );
}

export function calculateCustomerWithdrawalSummary(input: {
  rawLedgerBalance: unknown;
  pendingTotal: unknown;
  completedTotal: unknown;
}): CustomerWithdrawalSummary {
  const rawPaise = toPaise(input.rawLedgerBalance);
  const inProgressPaise = Math.max(0, toPaise(input.pendingTotal));
  const paidPaise = Math.max(0, toPaise(input.completedTotal));
  const availablePaise = Math.max(0, rawPaise);
  const deficitPaise = rawPaise < 0 ? Math.abs(rawPaise) : 0;
  // Withdrawal requests already debit the ledger on submission, so remaining owed is raw ledger + reserved requests.
  const remainingPaise = Math.max(0, rawPaise + inProgressPaise);

  return {
    availableBalance: fromPaise(availablePaise),
    deficit: fromPaise(deficitPaise),
    withdrawalInProgress: fromPaise(inProgressPaise),
    totalPaid: fromPaise(paidPaise),
    remainingToBePaid: fromPaise(remainingPaise),
  };
}

export async function getAdminWithdrawalSummaryFromDb(): Promise<AdminWithdrawalSummary> {
  const groups = await prisma.withdrawal.groupBy({
    by: ["status"],
    _count: { _all: true },
    _sum: { amount: true },
  });

  return summarizeAdminWithdrawalBuckets(
    groups.map((g) => ({
      status: g.status,
      count: g._count._all,
      amount: g._sum.amount ?? 0,
    }))
  );
}
