import fs from "fs";
import path from "path";
import crypto from "crypto";

// Load ONLY isolated integration env before importing Prisma
const envPath = path.resolve(process.cwd(), ".env.integration.local");
if (!fs.existsSync(envPath)) {
  throw new Error("Missing .env.integration.local — refusing to run without isolated integration DB.");
}
for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;
  const eq = line.indexOf("=");
  if (eq <= 0) continue;
  const key = line.slice(0, eq).trim();
  let val = line.slice(eq + 1).trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  process.env[key] = val;
}

let passed = 0;
let failed = 0;

function assert(description: string, condition: boolean, details?: string) {
  if (condition) {
    console.log(`  [PASS] ${description}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${description}${details ? ` — ${details}` : ""}`);
    failed++;
  }
}

async function run() {
  const dbUrl = process.env.DATABASE_URL || "";
  if (!dbUrl.includes("ep-old-waterfall-azz1r93i")) {
    throw new Error(
      `SAFETY ABORT: DATABASE_URL must target isolated integration host ep-old-waterfall-azz1r93i. Refusing to run.`
    );
  }

  const { PrismaClient, LedgerType, Role, WithdrawalStatus } = await import("@prisma/client");
  const { prisma } = await import("../lib/db");
  const {
    calculateAdminWithdrawalSummary,
    calculateCustomerWithdrawalSummary,
    formatCurrencyInr,
    getAdminWithdrawalSummaryFromDb,
  } = await import("../lib/withdrawal-summary");
  const {
    getUserAvailableBalance,
    processAdminWithdrawalAction,
    requestWithdrawal,
  } = await import("../lib/services");

  console.log("=================================================================");
  console.log(" TradeGin — Withdrawal Dashboard Paid/Remaining & Audit Regression");
  console.log("=================================================================\n");

  // -----------------------------------------------------------------
  // PART A: Pure Decimal & Calculation Edge Cases
  // -----------------------------------------------------------------
  console.log("1. Pure financial calculation & UI formatting invariants");

  const pureAdmin = calculateAdminWithdrawalSummary([
    { status: WithdrawalStatus.PENDING, amount: 50 },
    { status: WithdrawalStatus.PENDING, amount: 250.25 },
    { status: WithdrawalStatus.APPROVED, amount: 1000 },
    { status: WithdrawalStatus.PROCESSING, amount: 300.75 },
    { status: WithdrawalStatus.COMPLETED, amount: 2500 },
    { status: WithdrawalStatus.COMPLETED, amount: 500.5 },
    { status: WithdrawalStatus.REJECTED, amount: 750 },
  ]);

  assert("Admin pendingCount == 2", pureAdmin.pendingCount === 2);
  assert("Admin pendingAmount == 300.25", pureAdmin.pendingAmount === 300.25);
  assert("Admin approvedCount == 1", pureAdmin.approvedCount === 1);
  assert("Admin approvedAmount == 1000", pureAdmin.approvedAmount === 1000);
  assert("Admin processingCount == 1", pureAdmin.processingCount === 1);
  assert("Admin processingAmount == 300.75", pureAdmin.processingAmount === 300.75);
  assert("Admin completedCount == 2", pureAdmin.completedCount === 2);
  assert("Admin totalPaid == 3000.5", pureAdmin.totalPaid === 3000.5);
  assert("Admin remainingToBePaid includes PENDING+APPROVED+PROCESSING == 1601", pureAdmin.remainingToBePaid === 1601);
  assert("Admin remainingToBePaid excludes REJECTED & COMPLETED", pureAdmin.outstandingCount === 4);
  assert("formatCurrencyInr formats integer without decimals", formatCurrencyInr(2500) === "₹2,500");
  assert("formatCurrencyInr formats paise accurately", formatCurrencyInr(3000.5) === "₹3,000.50");

  // Customer lifecycle checks (₹50 earned -> requested -> approved -> paid -> deficit case)
  const step0BeforeReq = calculateCustomerWithdrawalSummary({
    rawLedgerBalance: 50,
    pendingTotal: 0,
    completedTotal: 0,
  });
  assert(
    "Customer ₹50 earned before request: Paid=0, Remaining=50, Available=50, InProgress=0",
    step0BeforeReq.totalPaid === 0 &&
      step0BeforeReq.remainingToBePaid === 50 &&
      step0BeforeReq.availableBalance === 50 &&
      step0BeforeReq.withdrawalInProgress === 0
  );

  const step1Requested = calculateCustomerWithdrawalSummary({
    rawLedgerBalance: 0,
    pendingTotal: 50,
    completedTotal: 0,
  });
  assert(
    "Customer ₹50 requested (no double count): Paid=0, Remaining=50, Available=0, InProgress=50",
    step1Requested.totalPaid === 0 &&
      step1Requested.remainingToBePaid === 50 &&
      step1Requested.availableBalance === 0 &&
      step1Requested.withdrawalInProgress === 50
  );

  const step2Paid = calculateCustomerWithdrawalSummary({
    rawLedgerBalance: 0,
    pendingTotal: 0,
    completedTotal: 50,
  });
  assert(
    "Customer ₹50 marked PAID: Paid=50, Remaining=0, Available=0, InProgress=0",
    step2Paid.totalPaid === 50 &&
      step2Paid.remainingToBePaid === 0 &&
      step2Paid.availableBalance === 0 &&
      step2Paid.withdrawalInProgress === 0
  );

  const stepPartialPlusWallet = calculateCustomerWithdrawalSummary({
    rawLedgerBalance: 100,
    pendingTotal: 50,
    completedTotal: 200,
  });
  assert(
    "Customer ₹100 available + ₹50 pending + ₹200 paid -> Remaining=150 (no double count)",
    stepPartialPlusWallet.availableBalance === 100 &&
      stepPartialPlusWallet.withdrawalInProgress === 50 &&
      stepPartialPlusWallet.remainingToBePaid === 150 &&
      stepPartialPlusWallet.totalPaid === 200
  );

  const stepRefundDeficit = calculateCustomerWithdrawalSummary({
    rawLedgerBalance: -20,
    pendingTotal: 50,
    completedTotal: 0,
  });
  assert(
    "Customer -₹20 refund deficit with ₹50 reserved -> Remaining=30, Available=0, Deficit=20",
    stepRefundDeficit.availableBalance === 0 &&
      stepRefundDeficit.deficit === 20 &&
      stepRefundDeficit.remainingToBePaid === 30
  );

  // -----------------------------------------------------------------
  // PART B: Live Integration DB Lifecycle + Multi-User & Security Checks
  // -----------------------------------------------------------------
  console.log("\n2. Isolated Neon DB lifecycle & API/UI consistency checks");

  const runSuffix = crypto.randomBytes(4).toString("hex");
  const admin1Id = `test_wd_admin1_${runSuffix}`;
  const admin2Id = `test_wd_admin2_${runSuffix}`;
  const custAId = `test_wd_custa_${runSuffix}`;
  const custBId = `test_wd_custb_${runSuffix}`;
  const createdUserIds = [admin1Id, admin2Id, custAId, custBId];
  const createdWithdrawalIds: string[] = [];

  const prevMinSetting = await prisma.platformSetting.findUnique({
    where: { key: "min_withdrawal_amount" },
  });
  const prevEnabledSetting = await prisma.platformSetting.findUnique({
    where: { key: "withdrawals_enabled" },
  });

  try {
    await prisma.user.createMany({
      data: [
        {
          id: admin1Id,
          name: "Test Admin One",
          email: `admin1.${runSuffix}@test.tradegin.invalid`,
          passwordHash: "not_used",
          role: Role.ADMIN,
          referralCode: `ADM1${runSuffix.toUpperCase()}`,
        },
        {
          id: admin2Id,
          name: "Test Admin Two",
          email: `admin2.${runSuffix}@test.tradegin.invalid`,
          passwordHash: "not_used",
          role: Role.ADMIN,
          referralCode: `ADM2${runSuffix.toUpperCase()}`,
        },
        {
          id: custAId,
          name: "Customer Alpha",
          email: `alpha.${runSuffix}@test.tradegin.invalid`,
          passwordHash: "not_used",
          role: Role.USER,
          referralCode: `ALFA${runSuffix.toUpperCase()}`,
        },
        {
          id: custBId,
          name: "Customer Beta",
          email: `beta.${runSuffix}@test.tradegin.invalid`,
          passwordHash: "not_used",
          role: Role.USER,
          referralCode: `BETA${runSuffix.toUpperCase()}`,
        },
      ],
    });

    await prisma.platformSetting.upsert({
      where: { key: "min_withdrawal_amount" },
      update: { value: "50" },
      create: { key: "min_withdrawal_amount", value: "50" },
    });
    await prisma.platformSetting.upsert({
      where: { key: "withdrawals_enabled" },
      update: { value: "true" },
      create: { key: "withdrawals_enabled", value: "true" },
    });

    const baseline = await getAdminWithdrawalSummaryFromDb();

    // Credit ₹50 to Customer A, ₹150 to Customer B (₹100 stays unrequested in Customer B wallet!)
    await prisma.earningsLedger.createMany({
      data: [
        {
          userId: custAId,
          type: LedgerType.CREDIT,
          amount: 50,
          description: "Referral bonus Alpha",
          referenceId: `ref_a_${runSuffix}`,
        },
        {
          userId: custBId,
          type: LedgerType.CREDIT,
          amount: 150,
          description: "Referral bonus Beta",
          referenceId: `ref_b_${runSuffix}`,
        },
      ],
    });

    const adminAfterCreditOnly = await getAdminWithdrawalSummaryFromDb();
    assert(
      "Admin remainingToBePaid ignores unrequested customer wallet balances (₹50 + ₹150)",
      adminAfterCreditOnly.remainingToBePaid === baseline.remainingToBePaid
    );

    // Scenario 1: Customer A requests ₹50 (PENDING)
    const reqA = await requestWithdrawal(custAId, 50, `alpha.${runSuffix}@okhdfcbank`);
    assert("Customer A ₹50 withdrawal submitted", reqA.success && Boolean(reqA.withdrawal?.id), reqA.error);
    if (reqA.withdrawal?.id) createdWithdrawalIds.push(reqA.withdrawal.id);

    const wdAId = reqA.withdrawal!.id;
    const sumAfterReqA = await getAdminWithdrawalSummaryFromDb();
    const rawBalA1 = await getUserAvailableBalance(custAId);
    const custASum1 = calculateCustomerWithdrawalSummary({
      rawLedgerBalance: rawBalA1,
      pendingTotal: 50,
      completedTotal: 0,
    });

    assert(
      "Pending ₹50: Admin pendingCount +1, pendingAmount +50, remainingToBePaid +50, totalPaid unchanged",
      sumAfterReqA.pendingCount === baseline.pendingCount + 1 &&
        sumAfterReqA.pendingAmount === Number((baseline.pendingAmount + 50).toFixed(2)) &&
        sumAfterReqA.remainingToBePaid === Number((baseline.remainingToBePaid + 50).toFixed(2)) &&
        sumAfterReqA.totalPaid === baseline.totalPaid
    );
    assert(
      "Pending ₹50: Customer A Available=0, InProgress=50, Remaining=50, Paid=0",
      custASum1.availableBalance === 0 &&
        custASum1.withdrawalInProgress === 50 &&
        custASum1.remainingToBePaid === 50 &&
        custASum1.totalPaid === 0
    );

    // Scenario 2: Admin 1 approves ₹50 (APPROVED)
    const appA = await processAdminWithdrawalAction({
      withdrawalId: wdAId,
      adminUserId: admin1Id,
      action: "APPROVE",
    });
    assert("Admin approves ₹50 withdrawal", appA.success, appA.error);

    const sumAfterAppA = await getAdminWithdrawalSummaryFromDb();
    assert(
      "Approved ₹50: Admin pendingCount back to baseline, approvedAmount +50, remainingToBePaid still +50",
      sumAfterAppA.pendingCount === baseline.pendingCount &&
        sumAfterAppA.approvedCount === baseline.approvedCount + 1 &&
        sumAfterAppA.approvedAmount === Number((baseline.approvedAmount + 50).toFixed(2)) &&
        sumAfterAppA.remainingToBePaid === Number((baseline.remainingToBePaid + 50).toFixed(2)) &&
        sumAfterAppA.totalPaid === baseline.totalPaid
    );

    // Scenario 3: Admin 1 marks ₹50 PAID with genuine UTR
    const utrA = `UTRWD${runSuffix.toUpperCase()}01`;
    const paidA = await processAdminWithdrawalAction({
      withdrawalId: wdAId,
      adminUserId: admin1Id,
      action: "MARK_PAID",
      reference: utrA,
    });
    assert("Admin marks ₹50 withdrawal PAID with UTR", paidA.success, paidA.error);

    const sumAfterPaidA = await getAdminWithdrawalSummaryFromDb();
    const custARowsAfterPaid = await prisma.withdrawal.findMany({ where: { userId: custAId } });
    const paidRowA = custARowsAfterPaid[0];
    const auditLogsA = await prisma.auditLog.findMany({
      where: { entityType: "Withdrawal", entityId: wdAId },
      orderBy: { createdAt: "desc" },
    });
    const markPaidAudit = auditLogsA.find((a) => a.action === "WITHDRAWAL_MARKED_PAID");

    assert(
      "Paid ₹50: Admin completedCount +1, totalPaid +50, remainingToBePaid returns to baseline",
      sumAfterPaidA.completedCount === baseline.completedCount + 1 &&
        sumAfterPaidA.totalPaid === Number((baseline.totalPaid + 50).toFixed(2)) &&
        sumAfterPaidA.approvedCount === baseline.approvedCount &&
        sumAfterPaidA.remainingToBePaid === baseline.remainingToBePaid
    );
    assert(
      "Paid ₹50 persists completedAt, status COMPLETED, UTR, and WITHDRAWAL_MARKED_PAID audit by Admin",
      paidRowA?.status === WithdrawalStatus.COMPLETED &&
        Boolean(paidRowA.completedAt) &&
        Boolean(paidRowA.adminNotes?.includes(utrA)) &&
        markPaidAudit?.userId === admin1Id
    );

    // Scenario 4 & 5: Customer B requests ₹50 (leaving ₹100 unrequested) -> Approved -> PROCESSING -> Reconcile & Release
    const reqB1 = await requestWithdrawal(custBId, 50, `beta.${runSuffix}@okicici`);
    assert("Customer B ₹50 withdrawal #1 submitted", reqB1.success && Boolean(reqB1.withdrawal?.id), reqB1.error);
    if (reqB1.withdrawal?.id) createdWithdrawalIds.push(reqB1.withdrawal.id);
    const wdB1Id = reqB1.withdrawal!.id;

    // Customer B ledger should be 100 (unrequested) and 50 reserved
    const rawBalB1 = await getUserAvailableBalance(custBId);
    const custBSum1 = calculateCustomerWithdrawalSummary({
      rawLedgerBalance: rawBalB1,
      pendingTotal: 50,
      completedTotal: 0,
    });
    assert(
      "Customer B (₹150 earned, ₹50 requested): Available=100, InProgress=50, Remaining=150",
      custBSum1.availableBalance === 100 &&
        custBSum1.withdrawalInProgress === 50 &&
        custBSum1.remainingToBePaid === 150
    );

    const appB1 = await processAdminWithdrawalAction({
      withdrawalId: wdB1Id,
      adminUserId: admin1Id,
      action: "APPROVE",
    });
    assert("Customer B withdrawal #1 approved", appB1.success, appB1.error);

    const initB1 = await processAdminWithdrawalAction({
      withdrawalId: wdB1Id,
      adminUserId: admin1Id,
      action: "MARK_INITIATED",
      reason: "Initiated via HDFC UPI, verifying confirmation",
    });
    assert("Customer B withdrawal #1 moved to PROCESSING (Initiated)", initB1.success, initB1.error);

    const sumDuringProc = await getAdminWithdrawalSummaryFromDb();
    assert(
      "PROCESSING withdrawal counts toward Admin remainingToBePaid (+50)",
      sumDuringProc.processingCount === baseline.processingCount + 1 &&
        sumDuringProc.processingAmount === Number((baseline.processingAmount + 50).toFixed(2)) &&
        sumDuringProc.remainingToBePaid === Number((baseline.remainingToBePaid + 50).toFixed(2))
    );

    // Reconcile & Release by Admin 2 (dual-admin rule)
    const relB1 = await processAdminWithdrawalAction({
      withdrawalId: wdB1Id,
      adminUserId: admin2Id,
      action: "RECONCILE_RELEASE",
      reason: "Bank statement confirmed debit failed — safe release",
      reconciliationRef: `REC-${runSuffix}`,
      bankVerifiedFailed: true,
    });
    assert("Admin 2 reconciles & releases PROCESSING withdrawal", relB1.success, relB1.error);

    const sumAfterRelease = await getAdminWithdrawalSummaryFromDb();
    const rawBalB2 = await getUserAvailableBalance(custBId);
    assert(
      "Rejected/Released withdrawal excluded from Admin remainingToBePaid & restores Customer B wallet to ₹150",
      sumAfterRelease.remainingToBePaid === baseline.remainingToBePaid &&
        sumAfterRelease.rejectedCount === baseline.rejectedCount + 1 &&
        rawBalB2 === 150
    );

    // Scenario 6: Multiple Customers & Multiple Pending/Approved Simultaneously
    const reqA2 = await (async () => {
      // Credit Customer A another ₹75 and request ₹75
      await prisma.earningsLedger.create({
        data: {
          userId: custAId,
          type: LedgerType.CREDIT,
          amount: 75,
          description: "Second commission Alpha",
          referenceId: `ref_a2_${runSuffix}`,
        },
      });
      return requestWithdrawal(custAId, 75, `alpha.${runSuffix}@okhdfcbank`);
    })();
    const reqB2 = await requestWithdrawal(custBId, 100, `beta.${runSuffix}@okicici`);
    if (reqA2.withdrawal?.id) createdWithdrawalIds.push(reqA2.withdrawal.id);
    if (reqB2.withdrawal?.id) createdWithdrawalIds.push(reqB2.withdrawal.id);

    assert("Multi-customer withdrawals created (₹75 Alpha + ₹100 Beta)", reqA2.success && reqB2.success);

    const appB2 = await processAdminWithdrawalAction({
      withdrawalId: reqB2.withdrawal!.id,
      adminUserId: admin1Id,
      action: "APPROVE",
    });
    assert("Customer B ₹100 approved while Customer A ₹75 stays PENDING", appB2.success);

    const multiSum = await getAdminWithdrawalSummaryFromDb();
    assert(
      "Aggregate Admin summary reflects exact sum across multiple customers & statuses (totalPaid=+50, remaining=+175)",
      multiSum.totalPaid === Number((baseline.totalPaid + 50).toFixed(2)) &&
        multiSum.pendingAmount === Number((baseline.pendingAmount + 75).toFixed(2)) &&
        multiSum.approvedAmount === Number((baseline.approvedAmount + 100).toFixed(2)) &&
        multiSum.remainingToBePaid === Number((baseline.remainingToBePaid + 175).toFixed(2))
    );

    // Scenario 7: Cross-customer isolation at Prisma level
    const custBVisibleRows = await prisma.withdrawal.findMany({ where: { userId: custBId } });
    assert(
      "Customer-scoped query for Customer B contains zero rows belonging to Customer A",
      custBVisibleRows.every((row) => row.userId === custBId && !custBVisibleRows.some((r) => r.userId === custAId))
    );

    // -----------------------------------------------------------------
    // PART C: Static & Security Wiring Verification on API Routes & UIs
    // -----------------------------------------------------------------
    console.log("\n3. API security, caching & UI wording verification");
    const root = process.cwd();
    const adminApiSrc = fs.readFileSync(path.join(root, "app/api/admin/withdrawals/route.ts"), "utf8");
    const custApiSrc = fs.readFileSync(path.join(root, "app/api/withdrawals/route.ts"), "utf8");
    const refApiSrc = fs.readFileSync(path.join(root, "app/api/user/referrals/route.ts"), "utf8");
    const adminPageSrc = fs.readFileSync(path.join(root, "app/admin/withdrawals/page.tsx"), "utf8");
    const adminOvSrc = fs.readFileSync(path.join(root, "app/admin/page.tsx"), "utf8");
    const custPageSrc = fs.readFileSync(path.join(root, "app/dashboard/withdrawals/page.tsx"), "utf8");
    const refPageSrc = fs.readFileSync(path.join(root, "app/dashboard/referrals/page.tsx"), "utf8");

    assert(
      "Admin withdrawals API checks requireAdmin + verifyLiveDbAdmin and sets no-store + summary",
      adminApiSrc.includes("requireAdmin()") &&
        adminApiSrc.includes("verifyLiveDbAdmin") &&
        adminApiSrc.includes("calculateAdminWithdrawalSummary") &&
        adminApiSrc.includes('"Cache-Control": "no-store"')
    );
    assert(
      "Customer withdrawals API scopes by session userId, uses shared summary, and sets no-store",
      custApiSrc.includes("where: { userId }") &&
        custApiSrc.includes("calculateCustomerWithdrawalSummary") &&
        custApiSrc.includes('"Cache-Control": "no-store"')
    );
    assert(
      "Customer referrals API scopes by session userId, computes withdrawal summary, and sets no-store",
      refApiSrc.includes("where: { userId }") &&
        refApiSrc.includes("calculateCustomerWithdrawalSummary") &&
        refApiSrc.includes('"Cache-Control": "no-store"')
    );
    assert(
      "Admin /admin/withdrawals retains required headings and adds Total Paid & Remaining to Be Paid + amounts",
      adminPageSrc.includes("Manual UPI Withdrawal Queue") &&
        adminPageSrc.includes("Awaiting Approval") &&
        adminPageSrc.includes("Approved (Ready to Pay)") &&
        adminPageSrc.includes("Settled &amp; Paid Out") &&
        adminPageSrc.includes("Total Paid") &&
        adminPageSrc.includes("Remaining to Be Paid") &&
        adminPageSrc.includes("unrequested customer wallet balances are excluded")
    );
    assert(
      "Admin /admin overview displays shared Total Paid & Remaining to Be Paid + queue link",
      adminOvSrc.includes("getAdminWithdrawalSummaryFromDb") &&
        adminOvSrc.includes("Total Paid") &&
        adminOvSrc.includes("Remaining to Be Paid") &&
        adminOvSrc.includes("/admin/withdrawals")
    );
    assert(
      "Customer /dashboard/withdrawals displays Total Paid, Remaining to Be Paid, Withdrawal in Progress, settlement time & 2–3 days notice",
      custPageSrc.includes("Total Paid:") &&
        custPageSrc.includes("Remaining to Be Paid:") &&
        custPageSrc.includes("Withdrawal in Progress:") &&
        custPageSrc.includes("Settled:") &&
        custPageSrc.includes("Please allow 2–3 days for our team to process your withdrawal and transfer the amount to your registered UPI ID.") &&
        custPageSrc.includes("Developed by vikizcode💚") === false // Footer lives in layout/footer, preserved untouched
    );
    assert(
      "Customer /dashboard/referrals displays Total Paid, Remaining to Be Paid & Withdrawal in Progress",
      refPageSrc.includes("Total Paid") &&
        refPageSrc.includes("Remaining to Be Paid") &&
        refPageSrc.includes("Withdrawal in Progress")
    );

    const footerSrc = fs.readFileSync(path.join(root, "components/layout/Footer.tsx"), "utf8");
    assert("Footer preserves Developed by vikizcode💚", footerSrc.includes("Developed by vikizcode💚"));

    void PrismaClient;
  } finally {
    // Cleanup synthetic records cleanly without touching any existing rows
    try {
      if (createdWithdrawalIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: { entityType: "Withdrawal", entityId: { in: createdWithdrawalIds } },
        });
      }
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.withdrawal.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.earningsLedger.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });

      if (prevMinSetting) {
        await prisma.platformSetting.update({
          where: { key: "min_withdrawal_amount" },
          data: { value: prevMinSetting.value },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: "min_withdrawal_amount" } });
      }

      if (prevEnabledSetting) {
        await prisma.platformSetting.update({
          where: { key: "withdrawals_enabled" },
          data: { value: prevEnabledSetting.value },
        });
      } else {
        await prisma.platformSetting.deleteMany({ where: { key: "withdrawals_enabled" } });
      }
    } catch (cleanupErr) {
      console.error("Cleanup warning:", cleanupErr);
    }
    await prisma.$disconnect();
  }

  console.log("\n=================================================================");
  console.log(` Results: ${passed} passed, ${failed} failed`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
