/**
 * TradeGin — Safe Referral Reconciliation Audit Utility (Read-Only Dry-Run by Default)
 *
 * Scans referral records, purchases, and earnings ledger entries to classify:
 *  - Pending referrals with no qualifying paid purchase (true pending)
 *  - Pending referrals with an eligible verified PAID purchase (missing reward)
 *  - Pending referrals with an ineligible PAID purchase (e.g. ₹1 heavily discounted or ineligible product)
 *  - Referred users (referredById != null) missing a Referral row
 *  - REWARDED referrals missing a matching CREDIT in EarningsLedger
 *  - Potential duplicate CREDIT rows for the same purchase
 *  - Existing credited / reversed / ineligible totals
 *
 * Usage:
 *   tsx scripts/audit-referrals-reconciliation.ts --env=.env.integration.local
 *   tsx scripts/audit-referrals-reconciliation.ts --snapshot=backups/production-pre-migration-....json
 */

import fs from "fs";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PrismaClient } = require(path.resolve(process.cwd(), "node_modules/@prisma/client"));

interface AuditFinding {
  category:
    | "TRUE_PENDING_NO_PURCHASE"
    | "ELIGIBLE_PAID_MISSING_REWARD"
    | "PAID_INELIGIBLE_STUCK_PENDING"
    | "REFERRED_USER_MISSING_REFERRAL_ROW"
    | "REWARDED_MISSING_LEDGER_CREDIT"
    | "DUPLICATE_LEDGER_CREDIT"
    | "CREDITED_OK"
    | "INELIGIBLE_OK"
    | "REVERSED_OK";
  referralId?: string;
  referredUserId: string;
  referrerId?: string;
  purchaseId?: string;
  productType?: string;
  finalPrice?: number;
  expectedAction: string;
  details: string;
}

function loadEnv(rel: string): Record<string, string> {
  const full = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(full)) throw new Error(`Env file not found: ${rel}`);
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

export async function runReferralAuditFromDb(prisma: InstanceType<typeof PrismaClient>) {
  const [referrals, referredUsersWithoutRow, settingsRows, ledgerCredits, categories, eligRows] =
    await Promise.all([
      prisma.referral.findMany({
        include: {
          referredUser: {
            select: {
              id: true,
              referredById: true,
              purchases: {
                select: {
                  id: true,
                  productId: true,
                  productType: true,
                  originalPrice: true,
                  discountAmount: true,
                  finalPrice: true,
                  couponCode: true,
                  paymentStatus: true,
                  createdAt: true,
                },
                orderBy: { createdAt: "asc" },
              },
            },
          },
          purchase: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.user.findMany({
        where: { referredById: { not: null }, referralReceived: null },
        select: {
          id: true,
          referredById: true,
          purchases: {
            where: { paymentStatus: "PAID" },
            select: { id: true, productType: true, finalPrice: true, productId: true },
          },
        },
      }),
      prisma.platformSetting.findMany({
        where: {
          key: {
            in: [
              "referral_commission_percent",
              "ebook_referral_amount",
              "strategy_fixed_reward_fallback",
              "course_referral_amount",
              "referral_eligible_types",
              "referral_program_enabled",
            ],
          },
        },
      }),
      prisma.earningsLedger.findMany({
        where: { type: "CREDIT" },
        select: { id: true, userId: true, amount: true, referenceId: true },
      }),
      prisma.category.findMany({ select: { id: true, name: true, slug: true, referralAmount: true } }),
      prisma.referralEligibility.findMany({ select: { productId: true, eligible: true, rewardOverride: true } }),
    ]);

  return analyzeDataset({
    referrals,
    referredUsersWithoutRow,
    settingsRows,
    ledgerCredits,
    categories,
    eligRows,
  });
}

interface AuditPurchaseRecord {
  id: string;
  userId?: string;
  productId: string;
  productType: string;
  originalPrice: unknown;
  discountAmount: unknown;
  finalPrice: unknown;
  couponCode: string | null;
  paymentStatus: string;
  createdAt?: unknown;
}

interface AuditReferralRecord {
  id: string;
  referrerId: string;
  referredUserId: string;
  purchaseId: string | null;
  rewardAmount: unknown;
  status: string;
  referredUser?: {
    id: string;
    referredById: string | null;
    purchases: AuditPurchaseRecord[];
  };
  purchase?: AuditPurchaseRecord | null;
}

interface AuditReferredUserMissingRow {
  id: string;
  referredById: string | null;
  purchases: Array<{
    id: string;
    productType: string;
    finalPrice: unknown;
    productId: string;
  }>;
}

interface SnapshotData {
  data: {
    users?: Array<{ id: string; referredById?: string | null }>;
    referrals?: AuditReferralRecord[];
    purchases?: AuditPurchaseRecord[];
    earningsLedger?: Array<{
      id: string;
      userId: string;
      type: string;
      amount: unknown;
      referenceId: string | null;
    }>;
    platformSettings?: Array<{ key: string; value: string }>;
    categories?: Array<{ id: string; name: string; slug: string; referralAmount: unknown }>;
    referralEligibility?: Array<{ productId: string; eligible: boolean; rewardOverride: unknown }>;
  };
}

export function runReferralAuditFromSnapshot(snapshotPath: string) {
  const full = path.resolve(process.cwd(), snapshotPath);
  const parsed = JSON.parse(fs.readFileSync(full, "utf8")) as SnapshotData;
  const d = parsed.data;
  const purchasesByUser = new Map<string, AuditPurchaseRecord[]>();
  for (const p of d.purchases || []) {
    if (!p.userId) continue;
    const arr = purchasesByUser.get(p.userId) || [];
    arr.push(p);
    purchasesByUser.set(p.userId, arr);
  }
  const purchaseById = new Map((d.purchases || []).map((p) => [p.id, p]));
  const referrals: AuditReferralRecord[] = (d.referrals || []).map((r) => ({
    ...r,
    referredUser: {
      id: r.referredUserId,
      referredById: r.referrerId,
      purchases: purchasesByUser.get(r.referredUserId) || [],
    },
    purchase: r.purchaseId ? purchaseById.get(r.purchaseId) || null : null,
  }));
  const referredUserIdsWithRow = new Set((d.referrals || []).map((r) => r.referredUserId));
  const referredUsersWithoutRow: AuditReferredUserMissingRow[] = (d.users || [])
    .filter((u) => Boolean(u.referredById) && !referredUserIdsWithRow.has(u.id))
    .map((u) => ({
      id: u.id,
      referredById: u.referredById ?? null,
      purchases: (purchasesByUser.get(u.id) || []).filter((p) => p.paymentStatus === "PAID"),
    }));
  const ledgerCredits = (d.earningsLedger || []).filter((e) => e.type === "CREDIT");

  return analyzeDataset({
    referrals,
    referredUsersWithoutRow,
    settingsRows: d.platformSettings || [],
    ledgerCredits,
    categories: d.categories || [],
    eligRows: d.referralEligibility || [],
  });
}

function analyzeDataset(input: {
  referrals: AuditReferralRecord[];
  referredUsersWithoutRow: AuditReferredUserMissingRow[];
  settingsRows: Array<{ key: string; value: string }>;
  ledgerCredits: Array<{ id: string; userId: string; amount: unknown; referenceId: string | null }>;
  categories: Array<{ id: string; name: string; slug: string; referralAmount: unknown }>;
  eligRows: Array<{ productId: string; eligible: boolean; rewardOverride: unknown }>;
}) {
  const settingsMap = new Map(input.settingsRows.map((s) => [s.key, s.value]));
  const rawPct = parseFloat(settingsMap.get("referral_commission_percent") ?? "10");
  const commissionPercent = Number.isFinite(rawPct) && rawPct >= 0 ? rawPct : 10;
  let eligibleTypes: string[] = ["EBOOK", "STRATEGY", "COURSE"];
  try {
    eligibleTypes = JSON.parse(settingsMap.get("referral_eligible_types") ?? '["EBOOK","STRATEGY","COURSE"]');
  } catch {}
  const eligMap = new Map(input.eligRows.map((e) => [e.productId, e]));

  const creditsByPurchase = new Map<string, typeof input.ledgerCredits>();
  for (const c of input.ledgerCredits) {
    if (!c.referenceId) continue;
    const arr = creditsByPurchase.get(c.referenceId) || [];
    arr.push(c);
    creditsByPurchase.set(c.referenceId, arr);
  }

  const findings: AuditFinding[] = [];

  for (const [purchaseId, credits] of creditsByPurchase.entries()) {
    if (credits.length > 1) {
      findings.push({
        category: "DUPLICATE_LEDGER_CREDIT",
        referredUserId: credits[0].userId,
        purchaseId,
        expectedAction: "MANUAL_INVESTIGATION_REQUIRED",
        details: `Found ${credits.length} CREDIT ledger rows for purchase ${purchaseId}`,
      });
    }
  }

  for (const u of input.referredUsersWithoutRow) {
    const paid = u.purchases?.[0];
    findings.push({
      category: "REFERRED_USER_MISSING_REFERRAL_ROW",
      referredUserId: u.id,
      referrerId: u.referredById ?? undefined,
      purchaseId: paid?.id,
      productType: paid?.productType,
      finalPrice: paid ? Number(paid.finalPrice) : undefined,
      expectedAction: paid ? "CREATE_AND_RECONCILE_REFERRAL" : "CREATE_PENDING_REFERRAL_ROW",
      details: paid
        ? `User has referredById=${u.referredById} and PAID purchase ${paid.id} (₹${paid.finalPrice}) with no Referral row.`
        : `User has referredById=${u.referredById} with no Referral row and no paid purchases.`,
    });
  }

  for (const r of input.referrals) {
    const paidPurchases = (r.referredUser?.purchases || []).filter(
      (p) => p.paymentStatus === "PAID" && Number(p.finalPrice) > 0
    );

    if (r.status === "REWARDED") {
      const credits = r.purchaseId ? creditsByPurchase.get(r.purchaseId) || [] : [];
      if (r.purchaseId && credits.length === 0) {
        findings.push({
          category: "REWARDED_MISSING_LEDGER_CREDIT",
          referralId: r.id,
          referredUserId: r.referredUserId,
          referrerId: r.referrerId,
          purchaseId: r.purchaseId,
          expectedAction: "MANUAL_LEDGER_INVESTIGATION",
          details: `Referral is REWARDED (₹${r.rewardAmount}) for purchase ${r.purchaseId}, but no matching CREDIT entry exists.`,
        });
      } else {
        findings.push({
          category: "CREDITED_OK",
          referralId: r.id,
          referredUserId: r.referredUserId,
          referrerId: r.referrerId,
          purchaseId: r.purchaseId || undefined,
          expectedAction: "NONE",
          details: `Credited ₹${Number(r.rewardAmount)} properly.`,
        });
      }
      continue;
    }

    if (r.status === "INELIGIBLE") {
      findings.push({
        category: "INELIGIBLE_OK",
        referralId: r.id,
        referredUserId: r.referredUserId,
        referrerId: r.referrerId,
        purchaseId: r.purchaseId || undefined,
        expectedAction: "NONE",
        details: "Properly marked INELIGIBLE.",
      });
      continue;
    }

    if (r.status === "REVERSED") {
      findings.push({
        category: "REVERSED_OK",
        referralId: r.id,
        referredUserId: r.referredUserId,
        referrerId: r.referrerId,
        purchaseId: r.purchaseId || undefined,
        expectedAction: "NONE",
        details: "Properly marked REVERSED after refund.",
      });
      continue;
    }

    // status === PENDING
    if (paidPurchases.length === 0) {
      findings.push({
        category: "TRUE_PENDING_NO_PURCHASE",
        referralId: r.id,
        referredUserId: r.referredUserId,
        referrerId: r.referrerId,
        expectedAction: "KEEP_PENDING",
        details: "Registered referred user has no paid purchase > ₹0 yet.",
      });
      continue;
    }

    const firstPaid = paidPurchases[0];
    const finalPrice = Number(firstPaid.finalPrice);
    const typeOk =
      eligibleTypes.includes(firstPaid.productType) ||
      (firstPaid.productType === "STRATEGY" && eligibleTypes.includes("EBOOK"));
    const prodElig = eligMap.get(firstPaid.productId);
    const computedPctReward = commissionPercent > 0 ? Math.round((finalPrice * commissionPercent) / 100) : 0;
    const rewardEst =
      prodElig && !prodElig.eligible
        ? 0
        : prodElig?.rewardOverride
        ? Math.min(Number(prodElig.rewardOverride), finalPrice)
        : Math.min(computedPctReward, finalPrice);

    if (!typeOk || (prodElig && !prodElig.eligible) || rewardEst <= 0) {
      findings.push({
        category: "PAID_INELIGIBLE_STUCK_PENDING",
        referralId: r.id,
        referredUserId: r.referredUserId,
        referrerId: r.referrerId,
        purchaseId: firstPaid.id,
        productType: firstPaid.productType,
        finalPrice,
        expectedAction: "PROPOSE_MARK_INELIGIBLE",
        details: `Stuck PENDING despite PAID purchase ${firstPaid.id} (₹${finalPrice}, coupon=${firstPaid.couponCode || "NONE"}): rounded commission=₹${rewardEst}. Should transition to INELIGIBLE (₹0 reward).`,
      });
    } else {
      findings.push({
        category: "ELIGIBLE_PAID_MISSING_REWARD",
        referralId: r.id,
        referredUserId: r.referredUserId,
        referrerId: r.referrerId,
        purchaseId: firstPaid.id,
        productType: firstPaid.productType,
        finalPrice,
        expectedAction: `PROPOSE_RECONCILE_REWARD_INR_${rewardEst}`,
        details: `Eligible PAID purchase ${firstPaid.id} (₹${finalPrice}) missing reward credit (~₹${rewardEst}).`,
      });
    }
  }

  const summary = {
    mode: "READ_ONLY_DRY_RUN",
    totalReferralsScanned: input.referrals.length,
    referredUsersMissingRow: input.referredUsersWithoutRow.length,
    countsByCategory: findings.reduce((acc, f) => {
      acc[f.category] = (acc[f.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
    findings,
  };
  return summary;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const snapshotArg = args.find((a) => a.startsWith("--snapshot="))?.slice("--snapshot=".length);
  const envArg = args.find((a) => a.startsWith("--env="))?.slice("--env=".length);

  (async () => {
    if (snapshotArg) {
      const report = runReferralAuditFromSnapshot(snapshotArg);
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    if (!envArg) {
      console.error("Usage: tsx scripts/audit-referrals-reconciliation.ts --env=<env-file> OR --snapshot=<json-file>");
      process.exit(1);
    }
    const env = loadEnv(envArg);
    const url = env.DIRECT_URL || env.DATABASE_URL;
    if (!url) throw new Error(`Missing DB URL in ${envArg}`);
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    try {
      const report = await runReferralAuditFromDb(prisma);
      console.log(JSON.stringify(report, null, 2));
    } finally {
      await prisma.$disconnect();
    }
  })().catch((e) => {
    console.error("Referral audit failed:", e?.message || e);
    process.exit(1);
  });
}
