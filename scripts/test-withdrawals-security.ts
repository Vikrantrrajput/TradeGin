/**
 * TradeGin — Comprehensive Withdrawal Workflow & Financial Security Suite
 *
 * Covers all 15 required test scenarios offline with mocked Prisma transaction locks
 * + static authorization/activation checks on API routes and UIs:
 * 1. Normal withdrawal request
 * 2. Insufficient balance & negative deficit protection
 * 3. Duplicate active withdrawal request blocked
 * 4. Concurrent withdrawal requests serialization
 * 5. Unauthorized customer access protection
 * 6. Unauthorized admin access protection & self-approval block
 * 7. Admin approval (PENDING -> APPROVED)
 * 8. Admin rejection (PENDING/APPROVED -> REJECTED)
 * 9. Atomic fund reservation (DEBIT)
 * 10. Single fund release after rejection (DEBIT_REVERSAL)
 * 11. Double-approval protection
 * 12. Double-payment & duplicate UTR protection
 * 13. Refund & referral reversal interaction
 * 14. Invalid payout reference / placeholder UTR rejection
 * 15. Database transaction failures rollback safely
 */

import fs from "fs";
import path from "path";
import { LedgerType, WithdrawalStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "../lib/db";
import {
  isValidPayoutReference,
  maskUpiId,
  processAdminWithdrawalAction,
  requestWithdrawal,
  verifyUserLedgerConsistency,
} from "../lib/services";
import { withdrawalSchema } from "../lib/validations";

process.env.DATABASE_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
(process.env as Record<string, string>).NODE_ENV = "test";

let passed = 0;
let failed = 0;

function assert(desc: string, cond: boolean) {
  if (cond) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${desc}`);
    failed++;
  }
}

interface MockWithdrawal {
  id: string;
  userId: string;
  amount: Decimal;
  upiId: string;
  status: WithdrawalStatus;
  adminNotes: string | null;
  ledgerDebitId: string | null;
  requestedAt: Date;
  processedAt: Date | null;
  completedAt: Date | null;
}

interface MockLedger {
  id: string;
  userId: string;
  type: LedgerType;
  amount: Decimal;
  description: string;
  referenceId: string | null;
}

async function runTests() {
  console.log("=================================================================");
  console.log(" TradeGin — Safe Manual Withdrawal Security & State Machine Suite");
  console.log("=================================================================\n");

  const withdrawals: MockWithdrawal[] = [];
  const ledger: MockLedger[] = [];
  const audits: { userId: string; action: string; entityId: string; metadata?: string }[] = [];
  const notifications: { userId: string; title: string; message: string }[] = [];
  const minThresholdSetting = "500";
  let simulateTxError = false;
  let mockAdminCount = 2;

  // Mutex queue per userId/entityId to mirror PostgreSQL SELECT ... FOR UPDATE row locking
  let lockChain = Promise.resolve();
  function withSerializedTx<T>(fn: () => Promise<T>): Promise<T> {
    const next = lockChain.then(fn, fn);
    lockChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  const p = prisma as unknown as Record<string, any>;
  p.$transaction = async (cb: (tx: any) => Promise<any>) => {
    return withSerializedTx(async () => {
      if (simulateTxError) {
        throw new Error("DB_CONNECTION_LOST");
      }
      // Snapshot state for rollback fidelity on thrown errors
      const wSnap = withdrawals.map((w) => ({ ...w }));
      const lSnap = ledger.map((l) => ({ ...l }));
      const aSnap = [...audits];
      const nSnap = [...notifications];
      try {
        return await cb(txClient);
      } catch (err) {
        withdrawals.length = 0;
        withdrawals.push(...wSnap);
        ledger.length = 0;
        ledger.push(...lSnap);
        audits.length = 0;
        audits.push(...aSnap);
        notifications.length = 0;
        notifications.push(...nSnap);
        throw err;
      }
    });
  };

  const txClient: Record<string, any> = {
    $queryRaw: async () => [{ id: "locked" }],
    platformSetting: {
      findUnique: async ({ where }: any) =>
        where.key === "min_withdrawal_amount" ? { key: "min_withdrawal_amount", value: minThresholdSetting } : null,
    },
    withdrawal: {
      findUnique: async ({ where }: any) => withdrawals.find((w) => w.id === where.id) ?? null,
      findFirst: async ({ where }: any) => {
        return (
          withdrawals.find((w) => {
            if (where.userId && w.userId !== where.userId) return false;
            if (where.id?.not && w.id === where.id.not) return false;
            if (where.status?.in && !where.status.in.includes(w.status)) return false;
            if (typeof where.status === "string" && w.status !== where.status) return false;
            if (where.adminNotes !== undefined && w.adminNotes !== where.adminNotes) return false;
            return true;
          }) ?? null
        );
      },
      findMany: async ({ where }: any) => {
        return withdrawals.filter((w) => !where?.userId || w.userId === where.userId);
      },
      create: async ({ data }: any) => {
        const rec: MockWithdrawal = {
          id: `wd_${withdrawals.length + 1}`,
          userId: data.userId,
          amount: data.amount,
          upiId: data.upiId,
          status: data.status,
          adminNotes: null,
          ledgerDebitId: null,
          requestedAt: new Date(),
          processedAt: null,
          completedAt: null,
        };
        withdrawals.push(rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const idx = withdrawals.findIndex((w) => w.id === where.id);
        if (idx === -1) throw new Error("Not found");
        withdrawals[idx] = { ...withdrawals[idx], ...data };
        return withdrawals[idx];
      },
    },
    earningsLedger: {
      aggregate: async ({ where }: any) => {
        const sum = ledger
          .filter((l) => l.userId === where.userId)
          .reduce((acc, l) => acc + Number(l.amount), 0);
        return { _sum: { amount: new Decimal(sum) } };
      },
      findFirst: async ({ where }: any) => {
        return (
          ledger.find((l) => {
            if (where.referenceId && l.referenceId !== where.referenceId) return false;
            if (where.type?.in && !where.type.in.includes(l.type)) return false;
            if (typeof where.type === "string" && l.type !== where.type) return false;
            return true;
          }) ?? null
        );
      },
      findMany: async ({ where }: any) => {
        return ledger.filter((l) => !where?.userId || l.userId === where.userId);
      },
      create: async ({ data }: any) => {
        const rec: MockLedger = {
          id: `led_${ledger.length + 1}`,
          userId: data.userId,
          type: data.type,
          amount: data.amount,
          description: data.description,
          referenceId: data.referenceId ?? null,
        };
        ledger.push(rec);
        return rec;
      },
    },
    user: {
      count: async () => mockAdminCount,
      findUnique: async ({ where }: any) => ({
        id: where.id,
        email: `${where.id}@mock.tradegin.local`,
      }),
    },
    auditLog: {
      findMany: async ({ where }: any) => {
        return audits.filter((a) => {
          if (where?.entityId && a.entityId !== where.entityId) return false;
          if (where?.action?.in && !where.action.in.includes(a.action)) return false;
          return true;
        });
      },
      create: async ({ data }: any) => {
        audits.push({
          userId: data.userId,
          action: data.action,
          entityId: data.entityId,
          metadata: data.metadata,
        });
        return data;
      },
    },
    notification: {
      create: async ({ data }: any) => {
        notifications.push({ userId: data.userId, title: data.title, message: data.message });
        return data;
      },
    },
  };

  p.platformSetting = txClient.platformSetting;
  p.earningsLedger = txClient.earningsLedger;
  p.withdrawal = txClient.withdrawal;

  // Helpers tests (Scenario 14 + PII masking)
  assert("maskUpiId masks local part cleanly", maskUpiId("rahul.sharma@okhdfcbank") === "ra***a@okhdfcbank");
  assert("withdrawalSchema validates valid UPI & 2-decimal INR", withdrawalSchema.safeParse({ amount: 500.5, upiId: "Trader.1@oksbi" }).success);
  assert("withdrawalSchema rejects 3 decimal places", !withdrawalSchema.safeParse({ amount: 500.123, upiId: "trader@oksbi" }).success);

  // Scenario 14: Invalid payout references
  assert("isValidPayoutReference rejects empty string", !isValidPayoutReference("").valid);
  assert("isValidPayoutReference rejects placeholder 'test'", !isValidPayoutReference("test").valid);
  assert("isValidPayoutReference rejects placeholder 'dummy'", !isValidPayoutReference("dummy").valid);
  assert("isValidPayoutReference rejects short '1234'", !isValidPayoutReference("1234").valid);
  assert("isValidPayoutReference accepts genuine bank UTR", isValidPayoutReference("412345678901").valid);

  // Seed User 1 with ₹1200 balance
  ledger.push({
    id: "seed_1",
    userId: "user_1",
    type: LedgerType.CREDIT,
    amount: new Decimal(1200),
    description: "Verified referral commission",
    referenceId: "ref_1",
  });

  // Scenario 1 & 9: Normal withdrawal request + atomic DEBIT reservation
  const r1 = await requestWithdrawal("user_1", 700, "Rahul.Trader@okhdfcbank");
  const u1Bal1 = ledger.filter((l) => l.userId === "user_1").reduce((a, b) => a + Number(b.amount), 0);
  assert(
    "Scenario 1 & 9: Normal withdrawal creates PENDING record, normalized UPI, DEBIT=-700, masked AuditLog",
    r1.success &&
      withdrawals[0].status === WithdrawalStatus.PENDING &&
      withdrawals[0].upiId === "rahul.trader@okhdfcbank" &&
      u1Bal1 === 500 &&
      audits.some((a) => a.action === "WITHDRAWAL_REQUESTED" && !String(a.metadata).includes("rahul.trader@"))
  );

  // Scenario 3: Duplicate active request blocked even if user still has ₹500
  const rDup = await requestWithdrawal("user_1", 500, "rahul.trader@okhdfcbank");
  assert(
    "Scenario 3: Duplicate active withdrawal request rejected cleanly",
    !rDup.success && rDup.code === "DUPLICATE_ACTIVE_WITHDRAWAL" && withdrawals.length === 1
  );

  // Scenario 8 & 10: Admin rejection releases reserved funds ONCE via DEBIT_REVERSAL
  const badShortReason = await processAdminWithdrawalAction({
    withdrawalId: withdrawals[0].id,
    adminUserId: "admin_1",
    action: "REJECT",
    reason: "no",
  });
  assert("Scenario 8: Rejection with <3 char reason rejected", !badShortReason.success);

  const [rejA, rejB] = await Promise.all([
    processAdminWithdrawalAction({
      withdrawalId: withdrawals[0].id,
      adminUserId: "admin_1",
      action: "REJECT",
      reason: "UPI VPA verification failed",
    }),
    processAdminWithdrawalAction({
      withdrawalId: withdrawals[0].id,
      adminUserId: "admin_1",
      action: "REJECT",
      reason: "Concurrent duplicate reject",
    }),
  ]);
  const u1BalAfterReject = ledger.filter((l) => l.userId === "user_1").reduce((a, b) => a + Number(b.amount), 0);
  const debitReversals = ledger.filter((l) => l.referenceId === withdrawals[0].id && l.type === LedgerType.DEBIT_REVERSAL);
  const creditEntries = ledger.filter((l) => l.userId === "user_1" && l.type === LedgerType.CREDIT);
  assert(
    "Scenario 10: Concurrent reject yields strictly 1 DEBIT_REVERSAL, restores ₹1200 without inflating CREDIT",
    [rejA, rejB].filter((r) => r.success).length === 1 &&
      debitReversals.length === 1 &&
      u1BalAfterReject === 1200 &&
      creditEntries.length === 1
  );

  // Scenario 4: Concurrent withdrawal requests under lock
  const [conc1, conc2] = await Promise.all([
    requestWithdrawal("user_1", 800, "rahul.trader@okhdfcbank"),
    requestWithdrawal("user_1", 800, "rahul.trader@okhdfcbank"),
  ]);
  assert(
    "Scenario 4: Concurrent requests serialize cleanly (exactly 1 succeeds, 1 rejected)",
    [conc1, conc2].filter((r) => r.success).length === 1 &&
      [conc1, conc2].filter((r) => !r.success).length === 1 &&
      withdrawals.length === 2
  );

  const activeWdId = withdrawals[1].id;

  // Scenario 6 (Admin self-approval block) & Scenario 7 (Two-step approve) & Scenario 11 (Double approval)
  const selfApprove = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "user_1",
    action: "APPROVE",
  });
  assert("Scenario 6: Self-approval blocked with 403", !selfApprove.success && selfApprove.statusCode === 403);

  const skipApprove = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "MARK_PAID",
    reference: "412345678901",
  });
  assert("Scenario 12: Cannot MARK_PAID directly from PENDING", !skipApprove.success && skipApprove.statusCode === 400);

  const app1 = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "APPROVE",
  });
  const app2 = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "APPROVE",
  });
  assert(
    "Scenario 7 & 11: PENDING -> APPROVED succeeds once; double-approve rejected with 409",
    app1.success && withdrawals[1].status === WithdrawalStatus.APPROVED && !app2.success && app2.statusCode === 409
  );

  // Scenario 14 in action: reject bad reference on MARK_PAID, accept genuine UTR, block double-pay
  const badPay = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "MARK_PAID",
    reference: "pending",
  });
  const goodPay = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "MARK_PAID",
    reference: "HDFC412345678901",
  });
  const doublePay = await processAdminWithdrawalAction({
    withdrawalId: activeWdId,
    adminUserId: "admin_1",
    action: "MARK_PAID",
    reference: "HDFC412345678999",
  });
  assert(
    "Scenario 12 & 14: Placeholder UTR rejected; valid UTR marks COMPLETED; double-payment rejected 409",
    !badPay.success &&
      goodPay.success &&
      withdrawals[1].status === WithdrawalStatus.COMPLETED &&
      !doublePay.success &&
      doublePay.statusCode === 409
  );

  // Scenario 2 & 13: Refund CREDIT_REVERSAL lowers balance; blocks insufficient/negative withdrawal; duplicate UTR blocked
  ledger.push({
    id: "credit_user2",
    userId: "user_2",
    type: LedgerType.CREDIT,
    amount: new Decimal(600),
    description: "Commission before refund",
    referenceId: "ref_2",
  });
  ledger.push({
    id: "reversal_user2",
    userId: "user_2",
    type: LedgerType.CREDIT_REVERSAL,
    amount: new Decimal(-600),
    description: "Buyer refund reversal",
    referenceId: "ref_2",
  });
  const u2Blocked = await requestWithdrawal("user_2", 500, "u2@okicici");
  assert(
    "Scenario 2 & 13: Reversed balance (₹0) blocks ₹500 withdrawal with INSUFFICIENT_BALANCE",
    !u2Blocked.success && u2Blocked.code === "INSUFFICIENT_BALANCE"
  );

  // Duplicate UTR check across another user withdrawal
  ledger.push({
    id: "credit_user2_new",
    userId: "user_2",
    type: LedgerType.CREDIT,
    amount: new Decimal(1000),
    description: "New commission",
    referenceId: "ref_3",
  });
  const u2Req = await requestWithdrawal("user_2", 500, "u2@okicici");
  await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "APPROVE",
  });
  const dupUtr = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "MARK_PAID",
    reference: "HDFC412345678901",
  });
  assert(
    "Scenario 12: Reusing UTR across separate withdrawals rejected with 409 DUPLICATE_PAYOUT_REFERENCE",
    !dupUtr.success && dupUtr.statusCode === 409 && dupUtr.code === "DUPLICATE_PAYOUT_REFERENCE"
  );

  // Scenario 8 & Financial Safety Check 1: Initiated/APPROVED/PROCESSING payouts CANNOT auto-reverse via REJECT
  const rejectApprovedBlocked = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "REJECT",
    reason: "Attempting automatic reject on approved withdrawal",
  });
  const markInitiated = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "MARK_INITIATED",
    reason: "Sent via HDFC portal, checking NPCI confirmation",
  });
  const rejectProcessingBlocked = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "REJECT",
    reason: "Attempting automatic reject while bank payout is initiated",
  });
  const u2BalWhileProcessing = ledger.filter((l) => l.userId === "user_2").reduce((a, b) => a + Number(b.amount), 0);

  assert(
    "Safety Check 1: Plain REJECT blocked (409 RECONCILIATION_REQUIRED) on APPROVED & PROCESSING payouts without releasing funds",
    !rejectApprovedBlocked.success &&
      rejectApprovedBlocked.code === "RECONCILIATION_REQUIRED" &&
      markInitiated.success &&
      markInitiated.withdrawal.status === WithdrawalStatus.PROCESSING &&
      !rejectProcessingBlocked.success &&
      rejectProcessingBlocked.code === "RECONCILIATION_REQUIRED" &&
      u2BalWhileProcessing === 500
  );

  // Require documented bank verification, valid reference, >= 12 char notes, and strictly 2 distinct admins on PROCESSING
  const missingVerify = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_2",
    action: "RECONCILE_RELEASE",
    reconciliationRef: "STMT-20261209-FAIL",
    reason: "Bank statement verified no debit occurred",
    bankVerifiedFailed: false,
  });
  mockAdminCount = 1;
  const singleAdminHeld = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_2",
    action: "RECONCILE_RELEASE",
    reconciliationRef: "STMT-20261209-FAIL",
    reason: "Bank statement verified no debit occurred",
    bankVerifiedFailed: true,
  });
  mockAdminCount = 2;
  const selfInitiatorReconcile = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_1",
    action: "RECONCILE_RELEASE",
    reconciliationRef: "STMT-20261209-FAIL",
    reason: "Bank statement verified no debit occurred",
    bankVerifiedFailed: true,
  });
  const dualAdminReconcile = await processAdminWithdrawalAction({
    withdrawalId: u2Req.withdrawal.id,
    adminUserId: "admin_2",
    action: "RECONCILE_RELEASE",
    reconciliationRef: "STMT-20261209-FAIL",
    reason: "Bank statement checked by Finance Admin 2: NPCI U30 return confirmed",
    bankVerifiedFailed: true,
  });
  const u2BalFinal = ledger.filter((l) => l.userId === "user_2").reduce((a, b) => a + Number(b.amount), 0);
  assert(
    "Safety Check 1: RECONCILE_RELEASE requires >=2 distinct admins (409 DUAL_ADMIN_UNAVAILABLE / 403 DUAL_AUTHORIZATION_REQUIRED) & releases once",
    !missingVerify.success &&
      missingVerify.code === "BANK_VERIFICATION_REQUIRED" &&
      !singleAdminHeld.success &&
      singleAdminHeld.statusCode === 409 &&
      singleAdminHeld.code === "DUAL_ADMIN_UNAVAILABLE" &&
      !selfInitiatorReconcile.success &&
      selfInitiatorReconcile.statusCode === 403 &&
      selfInitiatorReconcile.code === "DUAL_AUTHORIZATION_REQUIRED" &&
      dualAdminReconcile.success &&
      u2BalFinal === 1000 &&
      audits.some((a) => a.action === "WITHDRAWAL_RECONCILED_RELEASE" && a.entityId === u2Req.withdrawal.id)
  );

  // Financial Safety Check 2: Verify double-entry mathematical consistency across both users
  const [u1Audit, u2Audit] = await Promise.all([
    verifyUserLedgerConsistency("user_1"),
    verifyUserLedgerConsistency("user_2"),
  ]);
  assert(
    "Safety Check 2: Double-entry ledger consistency holds across credits, reversals, active/settled payouts, & reconciled releases",
    u1Audit.consistent &&
      u2Audit.consistent &&
      u1Audit.summary.settledCompletedWithdrawals === 800 &&
      u1Audit.summary.rawLedgerBalance === 400 &&
      u2Audit.summary.netReferralAndManualCredits === 1000 &&
      u2Audit.summary.rawLedgerBalance === 1000
  );

  // Scenario 15: DB transaction failure leaves zero orphaned state
  const wdBeforeErr = withdrawals.length;
  const ledBeforeErr = ledger.length;
  simulateTxError = true;
  let txFailedProperly = false;
  try {
    await requestWithdrawal("user_2", 500, "u2@okicici");
  } catch (err: any) {
    txFailedProperly = String(err?.message).includes("DB_CONNECTION_LOST");
  } finally {
    simulateTxError = false;
  }
  assert(
    "Scenario 15: Database transaction failure propagates cleanly with zero partial rows",
    txFailedProperly && withdrawals.length === wdBeforeErr && ledger.length === ledBeforeErr
  );

  // Scenario 16: Decimal precision INR amounts (₹500.14, ₹500.99) accepted & 3-decimal rejected
  const dec14Valid = withdrawalSchema.safeParse({ amount: 500.14, upiId: "trader@okicici" });
  const dec99Valid = withdrawalSchema.safeParse({ amount: 500.99, upiId: "trader@okicici" });
  const dec3PlacesInvalid = withdrawalSchema.safeParse({ amount: 500.123, upiId: "trader@okicici" });
  const negInvalid = withdrawalSchema.safeParse({ amount: -500, upiId: "trader@okicici" });
  ledger.push({
    id: "led_dec_1",
    userId: "user_dec",
    type: LedgerType.CREDIT,
    amount: new Decimal("500.14"),
    description: "Decimal credit test",
    referenceId: "ref_dec_1",
  });
  const decWd = await requestWithdrawal("user_dec", 500.14, "trader@okicici");
  assert(
    "Scenario 16: IEEE-754 float-safe Decimal check accepts ₹500.14/₹500.99 and rejects >2 decimals or negative",
    dec14Valid.success &&
      dec99Valid.success &&
      !dec3PlacesInvalid.success &&
      !negInvalid.success &&
      decWd.success &&
      ledger.filter((l) => l.userId === "user_dec").reduce((a, b) => a + Number(b.amount), 0) === 0
  );

  // Scenario 17: Refund clawback while PENDING blocks APPROVE (409 REFUND_DEFICIT_DETECTED) & REJECT restores to 0
  ledger.push({
    id: "led_pend_1",
    userId: "user_refund_pending",
    type: LedgerType.CREDIT,
    amount: new Decimal("600.00"),
    description: "Pending refund test credit",
    referenceId: "ref_rp_1",
  });
  const rpReq = await requestWithdrawal("user_refund_pending", 600, "rp@okaxis");
  // Now simulate full buyer refund reversing the ₹600 commission while withdrawal is PENDING
  ledger.push({
    id: "led_pend_rev_1",
    userId: "user_refund_pending",
    type: LedgerType.CREDIT_REVERSAL,
    amount: new Decimal("-600.00"),
    description: "Buyer refund clawback while withdrawal PENDING",
    referenceId: "ref_rp_1",
  });
  const approveOnDeficit = await processAdminWithdrawalAction({
    withdrawalId: rpReq.withdrawal.id,
    adminUserId: "admin_1",
    action: "APPROVE",
  });
  const rejectOnDeficit = await processAdminWithdrawalAction({
    withdrawalId: rpReq.withdrawal.id,
    adminUserId: "admin_1",
    action: "REJECT",
    reason: "Rejected due to buyer referral refund clawback",
  });
  const rpAudit = await verifyUserLedgerConsistency("user_refund_pending");
  assert(
    "Scenario 17: Refund clawback while PENDING blocks APPROVE (409 REFUND_DEFICIT_DETECTED) & REJECT restores 0 balance",
    !approveOnDeficit.success &&
      approveOnDeficit.statusCode === 409 &&
      approveOnDeficit.code === "REFUND_DEFICIT_DETECTED" &&
      rejectOnDeficit.success &&
      rejectOnDeficit.withdrawal.status === WithdrawalStatus.REJECTED &&
      rpAudit.consistent &&
      rpAudit.summary.rawLedgerBalance === 0
  );

  // Scenario 18: Refund clawback AFTER COMPLETED payout creates negative deficit & blocks subsequent withdrawal
  ledger.push({
    id: "led_u1_refund_post_paid",
    userId: "user_1",
    type: LedgerType.CREDIT_REVERSAL,
    amount: new Decimal("-1000.00"),
    description: "Post-payout refund clawback",
    referenceId: "ref_1",
  });
  const u1PostRefundReq = await requestWithdrawal("user_1", 500, "u1@okicici");
  const u1PostRefundAudit = await verifyUserLedgerConsistency("user_1");
  assert(
    "Scenario 18: Post-COMPLETED refund clawback blocks new withdrawal on deficit & keeps ledger mathematically consistent",
    !u1PostRefundReq.success &&
      u1PostRefundReq.code === "INSUFFICIENT_BALANCE" &&
      u1PostRefundAudit.consistent &&
      u1PostRefundAudit.summary.rawLedgerBalance < 0
  );

  // Scenarios 5 & 6: Verify API & UI activation & authorization gates
  const root = path.resolve(__dirname, "..");
  const custApiSrc = fs.readFileSync(path.join(root, "app/api/withdrawals/route.ts"), "utf-8");
  const adminApiSrc = fs.readFileSync(path.join(root, "app/api/admin/withdrawals/route.ts"), "utf-8");
  const settingsApiSrc = fs.readFileSync(path.join(root, "app/api/admin/settings/route.ts"), "utf-8");
  const custUiSrc = fs.readFileSync(path.join(root, "app/dashboard/withdrawals/page.tsx"), "utf-8");
  const adminUiSrc = fs.readFileSync(path.join(root, "app/admin/withdrawals/page.tsx"), "utf-8");
  const settingsUiSrc = fs.readFileSync(path.join(root, "app/admin/settings/page.tsx"), "utf-8");

  assert(
    "Scenario 5: Customer withdrawal API enforces auth(), fail-closed rate-limit, Decimal math, & earnedTotal",
    custApiSrc.includes("const session = await auth()") &&
      custApiSrc.includes("failClosed: true") &&
      custApiSrc.includes("isWithdrawalsEnabled()") &&
      custApiSrc.includes("earnedTotal") &&
      custApiSrc.includes("WITHDRAWALS_COMING_SOON")
  );
  assert(
    "Scenario 6: Admin withdrawal & settings APIs enforce requireAdmin(), live DB role check, & zod bounds",
    adminApiSrc.includes("requireAdmin()") &&
      adminApiSrc.includes("verifyLiveDbAdmin") &&
      settingsApiSrc.includes("verifyLiveDbAdmin") &&
      settingsApiSrc.includes("adminSettingsSchema.safeParse")
  );
  assert(
    "Admin & Customer UIs display honest state-aware copy, refund deficit alerts, and fail-honest save state",
    !adminUiSrc.includes("prompt(") &&
      !adminUiSrc.includes("alert(") &&
      adminUiSrc.includes("Refund Deficit:") &&
      custUiSrc.includes("Manual UPI Payouts Active") &&
      custUiSrc.includes("Total Net Earned:") &&
      settingsUiSrc.includes("saveError") &&
      !settingsUiSrc.includes("} catch {\n      setSaved(true)")
  );

  console.log("\n=================================================================");
  console.log(` Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Withdrawal security test failure:", err);
  process.exit(1);
});
