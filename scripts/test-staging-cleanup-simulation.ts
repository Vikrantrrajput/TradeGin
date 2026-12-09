/**
 * TradeGin — Phase 3 Staging Cleanup Simulation (Test-Only Accounts)
 *
 * Runs strictly on Staging Neon (ep-wandering-wildflower-az92prx9).
 * Creates temporary simulation accounts ONLY, leaves ALL 26 existing Staging users & admins
 * completely untouched, verifies cleanup + re-registration + login + zero orphans, and restores
 * Staging DB to its exact baseline counts before exiting.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Decimal } from "@prisma/client/runtime/library";
import { LedgerType, PaymentStatus, PrismaClient, ProductType, Role } from "@prisma/client";
import { runSafeAccountCleanup } from "./safe-account-cleanup";

function loadStagingUrl(): { url: string; host: string } {
  const full = path.resolve(process.cwd(), ".env.staging.local");
  if (!fs.existsSync(full)) throw new Error(".env.staging.local not found");
  const map: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) map[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  const url = map.DIRECT_URL || map.DATABASE_URL;
  if (!url) throw new Error("Missing DIRECT_URL in .env.staging.local");
  const host = new URL(url).host;
  if (!host.includes("ep-wandering-wildflower-az92prx9")) {
    throw new Error(`SAFETY ABORT: Refusing simulation against non-staging host ${host}`);
  }
  return { url, host };
}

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

async function main() {
  const { url, host } = loadStagingUrl();
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const runTag = `sim_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

  const emailA = `${runTag}_disposable@staging.tradegin.internal`;
  const emailB = `${runTag}_financial@staging.tradegin.internal`;
  const emailAdm = `${runTag}_admin@staging.tradegin.internal`;

  const createdIds: string[] = [];
  let simPurchaseId: string | null = null;
  let simLedgerId: string | null = null;

  console.log("=================================================================");
  console.log(` TradeGin Phase 3 Staging Cleanup Simulation (${host})`);
  console.log("=================================================================\n");

  const baselineUsers = await prisma.user.count();
  const baselineAdmins = await prisma.user.count({ where: { role: Role.ADMIN } });
  const baselinePurchases = await prisma.purchase.count();
  const baselineLedger = await prisma.earningsLedger.count();

  try {
    // 1. Seed 3 temporary simulation accounts (leaving all existing accounts untouched)
    const oldPasswordHash = await bcrypt.hash("OldSimPass!99", 12);
    const simUserA = await prisma.user.create({
      data: {
        name: "Sim Disposable A",
        email: emailA,
        passwordHash: oldPasswordHash,
        role: Role.USER,
        referralCode: `SIMA_${runTag.slice(-6).toUpperCase()}`,
      },
    });
    createdIds.push(simUserA.id);

    await prisma.notification.create({
      data: {
        userId: simUserA.id,
        title: "Welcome Sim",
        message: "Temporary notification",
        type: "SYSTEM",
      },
    });
    await prisma.verificationToken.create({
      data: {
        identifier: emailA.toUpperCase(),
        token: `tok_${runTag}`,
        expires: new Date(Date.now() + 3600_000),
      },
    });

    const simUserB = await prisma.user.create({
      data: {
        name: "Sim Financial B",
        email: emailB,
        passwordHash: oldPasswordHash,
        role: Role.USER,
        referralCode: `SIMB_${runTag.slice(-6).toUpperCase()}`,
      },
    });
    createdIds.push(simUserB.id);

    const pB = await prisma.purchase.create({
      data: {
        userId: simUserB.id,
        productId: `sim_prod_${runTag}`,
        productType: ProductType.EBOOK,
        originalPrice: new Decimal("499.00"),
        finalPrice: new Decimal("499.00"),
        paymentStatus: PaymentStatus.PAID,
        razorpayOrderId: `ord_${runTag}`,
      },
    });
    simPurchaseId = pB.id;

    const lB = await prisma.earningsLedger.create({
      data: {
        userId: simUserB.id,
        type: LedgerType.CREDIT,
        amount: new Decimal("100.00"),
        description: `Sim credit ${runTag}`,
        referenceId: pB.id,
      },
    });
    simLedgerId = lB.id;

    const simAdmin = await prisma.user.create({
      data: {
        name: "Sim Protected Admin",
        email: emailAdm,
        passwordHash: oldPasswordHash,
        role: Role.ADMIN,
        referralCode: `SIMADM_${runTag.slice(-5).toUpperCase()}`,
      },
    });
    createdIds.push(simAdmin.id);

    // 2. Dry-run preview against all 3 simulation accounts
    const dryRes = await runSafeAccountCleanup({
      prisma,
      targetHost: host,
      allowlistEmails: [emailA.toUpperCase(), emailB, emailAdm],
      mode: "delete-disposable",
      execute: false,
    });
    assert(
      "Dry-run identifies 1 deletable Class A, blocks Class B financial, and blocks Class C ADMIN",
      dryRes.dryRun &&
        dryRes.appliedCount === 0 &&
        dryRes.targets.length === 3 &&
        dryRes.targets.find((t) => t.id === simUserA.id)?.actionPlanned.includes("WOULD_DELETE_DISPOSABLE") === true &&
        dryRes.targets.find((t) => t.id === simUserB.id)?.actionPlanned.includes("BLOCKED_FOR_DELETE") === true &&
        dryRes.targets.find((t) => t.id === simAdmin.id)?.actionPlanned.includes("BLOCKED (ADMIN") === true
    );

    // 3. Execute delete-disposable across the allowlist (must delete ONLY SimUserA!)
    const execDel = await runSafeAccountCleanup({
      prisma,
      targetHost: host,
      allowlistEmails: [emailA.toUpperCase(), emailB, emailAdm],
      mode: "delete-disposable",
      execute: true,
      ownerProof: `STG_SIM_${runTag}`,
    });
    const simUserAAfterDel = await prisma.user.findUnique({ where: { id: simUserA.id } });
    const simAdminAfterDel = await prisma.user.findUnique({ where: { id: simAdmin.id } });
    const notifAfterDel = await prisma.notification.count({ where: { userId: simUserA.id } });
    const vtAfterDel = await prisma.verificationToken.count({
      where: { identifier: { equals: emailA, mode: "insensitive" } },
    });

    assert(
      "delete-disposable removes ONLY Class A account + cascading tokens/notifications; preserves Class B & ADMIN",
      execDel.appliedCount === 1 &&
        execDel.skippedCount === 2 &&
        simUserAAfterDel === null &&
        simAdminAfterDel?.role === Role.ADMIN &&
        notifAfterDel === 0 &&
        vtAfterDel === 0
    );

    // 4. Verify fresh registration with released emailA gets a NEW User.id and valid bcrypt login
    const existingCheck = await prisma.user.findFirst({
      where: { email: { equals: emailA, mode: "insensitive" } },
    });
    assert("Released emailA is free (case-insensitive check returns null)", existingCheck === null);

    const newPasswordPlain = "FreshOwnerPass#2026";
    const newHash = await bcrypt.hash(newPasswordPlain, 12);
    const reRegisteredA = await prisma.user.create({
      data: {
        name: "Fresh Re-Registered A",
        email: emailA.toLowerCase(),
        passwordHash: newHash,
        role: Role.USER,
        referralCode: `SIMNEW_${runTag.slice(-5).toUpperCase()}`,
      },
    });
    createdIds.push(reRegisteredA.id);

    const authUser = await prisma.user.findUnique({ where: { email: emailA } });
    const loginValid = authUser?.passwordHash ? await bcrypt.compare(newPasswordPlain, authUser.passwordHash) : false;
    assert(
      "Fresh registration with released email creates new distinct User.id & bcrypt login passes",
      reRegisteredA.id !== simUserA.id && loginValid
    );

    // 5. Verify archive-release on Class B preserves User.id & financial rows while freeing emailB
    const execArchive = await runSafeAccountCleanup({
      prisma,
      targetHost: host,
      allowlistIds: [simUserB.id],
      mode: "archive-release",
      execute: true,
      ownerProof: `STG_SIM_ARCHIVE_${runTag}`,
    });
    const archivedB = await prisma.user.findUnique({ where: { id: simUserB.id } });
    const purchaseStillLinked = await prisma.purchase.findUnique({ where: { id: pB.id } });
    const ledgerStillLinked = await prisma.earningsLedger.findUnique({ where: { id: lB.id } });
    const emailBFree = await prisma.user.findFirst({
      where: { email: { equals: emailB, mode: "insensitive" } },
    });

    assert(
      "archive-release preserves Class B User.id + Purchase + EarningsLedger untouched & releases emailB",
      execArchive.appliedCount === 1 &&
        archivedB?.id === simUserB.id &&
        archivedB?.passwordHash === null &&
        emailBFree === null &&
        purchaseStillLinked?.userId === simUserB.id &&
        ledgerStillLinked?.userId === simUserB.id
    );
  } finally {
    // Restore Staging DB to exact baseline state before exiting
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { entityId: { in: createdIds } },
          { userId: { in: createdIds } },
        ],
      },
    });
    await prisma.notification.deleteMany({ where: { userId: { in: createdIds } } });
    await prisma.verificationToken.deleteMany({
      where: { identifier: { in: [emailA, emailA.toUpperCase(), emailB] } },
    });
    if (simLedgerId) await prisma.earningsLedger.deleteMany({ where: { id: simLedgerId } });
    if (simPurchaseId) await prisma.purchase.deleteMany({ where: { id: simPurchaseId } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds } } });

    const finalUsers = await prisma.user.count();
    const finalAdmins = await prisma.user.count({ where: { role: Role.ADMIN } });
    const finalPurchases = await prisma.purchase.count();
    const finalLedger = await prisma.earningsLedger.count();

    assert(
      "Zero residual simulation rows left on Staging DB (exact baseline counts preserved)",
      finalUsers === baselineUsers &&
        finalAdmins === baselineAdmins &&
        finalPurchases === baselinePurchases &&
        finalLedger === baselineLedger
    );

    await prisma.$disconnect();
  }

  console.log("\n=================================================================");
  console.log(` Staging Simulation Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Simulation fatal error:", err?.message || err);
  process.exit(1);
});
