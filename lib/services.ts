import { prisma } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { NotificationType, LedgerType, Prisma, ReferralStatus, Role, WithdrawalStatus } from "@prisma/client";

// ============================================================
// SETTINGS HELPERS
// ============================================================

export async function getSetting(key: string, defaultValue: string = ""): Promise<string> {
  const setting = await prisma.platformSetting.findUnique({ where: { key } });
  return setting?.value ?? defaultValue;
}

export async function getSettingNumber(key: string, defaultValue: number): Promise<number> {
  const value = await getSetting(key, String(defaultValue));
  const num = parseFloat(value);
  return isNaN(num) ? defaultValue : num;
}

export async function getReferralSettings() {
  const keys = [
    "ebook_referral_amount",
    "strategy_fixed_reward_fallback",
    "course_referral_amount",
    "referral_reward_amount",
    "min_withdrawal_amount",
    "referral_eligible_types",
    "referral_commission_percent",
    "referral_program_enabled",
  ];
  let settings: { key: string; value: string }[] = [];
  try {
    settings = await prisma.platformSetting.findMany({
      where: { key: { in: keys } },
    });
  } catch {}

  const map = new Map(settings.map((s) => [s.key, s.value]));

  const parseSettingNum = (key: string, fallback: number): number => {
    const raw = map.get(key);
    if (raw === undefined || raw.trim() === "") return fallback;
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };

  const rawStrategyFallback = map.get("strategy_fixed_reward_fallback");
  const parsedStrategyFallback =
    rawStrategyFallback !== undefined && rawStrategyFallback.trim() !== ""
      ? parseFloat(rawStrategyFallback)
      : NaN;
  const strategyAmount =
    Number.isFinite(parsedStrategyFallback) && parsedStrategyFallback >= 0
      ? parsedStrategyFallback
      : null;

  const ebookAmount = parseSettingNum("ebook_referral_amount", 100);
  const courseAmount = parseSettingNum("course_referral_amount", 1000);
  const defaultAmount = parseSettingNum("referral_reward_amount", 100);
  const minWithdrawal = parseSettingNum("min_withdrawal_amount", 500);
  const commissionPercent = parseSettingNum("referral_commission_percent", 10);
  const programEnabledRaw = map.get("referral_program_enabled") ?? "true";
  const eligibleTypesRaw = map.get("referral_eligible_types") ?? '["EBOOK", "STRATEGY", "COURSE"]';

  let eligibleTypes: string[] = ["EBOOK", "STRATEGY", "COURSE"];
  try {
    eligibleTypes = JSON.parse(eligibleTypesRaw);
  } catch {}

  const enabled = programEnabledRaw !== "false";

  return {
    ebookAmount,
    strategyAmount,
    courseAmount,
    defaultAmount,
    minWithdrawal,
    eligibleTypes,
    commissionPercent,
    enabled,
  };
}

// ============================================================
// EARNINGS HELPERS
// ============================================================

export async function getUserAvailableBalance(userId: string): Promise<number> {
  const result = await prisma.earningsLedger.aggregate({
    where: { userId },
    _sum: {
      amount: true,
    },
  });
  // Credits are positive, debits are stored as negative
  return Number(result._sum.amount ?? 0);
}

export async function creditEarnings(
  userId: string,
  amount: number,
  description: string,
  referenceId?: string,
  tx?: any
) {
  const client = tx || prisma;
  return client.earningsLedger.create({
    data: {
      userId,
      type: LedgerType.CREDIT,
      amount: new Decimal(Math.abs(amount)),
      description,
      referenceId,
    },
  });
}

export async function debitEarnings(
  userId: string,
  amount: number,
  description: string,
  referenceId?: string,
  tx?: any
) {
  const client = tx || prisma;
  return client.earningsLedger.create({
    data: {
      userId,
      type: LedgerType.DEBIT,
      amount: new Decimal(-Math.abs(amount)), // stored as negative
      description,
      referenceId,
    },
  });
}

// ============================================================
// NOTIFICATION HELPERS
// ============================================================

export async function createNotification({
  userId,
  title,
  message,
  type = NotificationType.ANNOUNCEMENT,
}: {
  userId: string | null;
  title: string;
  message: string;
  type?: NotificationType;
}) {
  return prisma.notification.create({
    data: {
      userId,
      title,
      message,
      type,
    },
  });
}

// ============================================================
// REFERRAL HELPERS
// ============================================================

export async function processReferralReward(
  buyerId: string,
  purchaseId: string,
  productType: "EBOOK" | "COURSE" | "STRATEGY",
  finalPrice: number,
  externalTx?: any
) {
  // Skip if free purchase
  if (finalPrice <= 0) return;

  const executeReward = async (tx: any) => {
    const buyer = await tx.user.findUnique({
      where: { id: buyerId },
      select: { referredById: true, name: true },
    });

    if (!buyer?.referredById) return;

    // Prevent self-referral
    if (buyer.referredById === buyerId) return;

    const settings = await getReferralSettings();

    // Check if referral program is active
    if (!settings.enabled) return;

    // Check if this product type is eligible (STRATEGY defaults to EBOOK eligibility if setting predates STRATEGY)
    const isStrategyViaEbookDefault =
      productType === "STRATEGY" && settings.eligibleTypes.includes("EBOOK");
    const isTypeEligible =
      settings.eligibleTypes.includes(productType) || isStrategyViaEbookDefault;

    // Check if referred user already has a terminal referral outcome (one-time per referred user)
    const existingReferral = await tx.referral.findUnique({
      where: { referredUserId: buyerId },
    });

    if (
      existingReferral &&
      (existingReferral.status === ReferralStatus.REWARDED ||
        existingReferral.status === ReferralStatus.REVERSED ||
        existingReferral.status === ReferralStatus.INELIGIBLE)
    ) {
      return;
    }

    // Duplicate guard: check if ledger credit or reversal for this purchase already exists
    const existingCredit = await tx.earningsLedger.findFirst({
      where: {
        referenceId: purchaseId,
        type: { in: [LedgerType.CREDIT, LedgerType.CREDIT_REVERSAL] },
      },
    });
    if (existingCredit) return;

    // Get referrer (strict self-referral prevention guard)
    const referrer = await tx.user.findUnique({
      where: { id: buyer.referredById },
      select: { id: true, name: true },
    });
    if (!referrer || referrer.id === buyerId) return;

    // Reward precedence:
    // 1. Product-level ReferralEligibility override / ineligibility
    // 2. Category fixed override (EBOOK, COURSE, or STRATEGY matched by category name)
    // 3. Default percentage commission (referral_commission_percent > 0)
    // 4. Product-type fixed fallback when percent is 0 (ebook_referral_amount, strategy_fixed_reward_fallback, course_referral_amount)
    const percent = Number.isFinite(settings.commissionPercent) ? settings.commissionPercent : 10;
    let rewardAmount = 0;
    if (percent > 0) {
      rewardAmount = Math.max(0, Math.round((finalPrice * percent) / 100));
    } else if (productType === "EBOOK") {
      rewardAmount = settings.ebookAmount;
    } else if (productType === "STRATEGY") {
      rewardAmount = settings.strategyAmount ?? 0;
    } else if (productType === "COURSE") {
      rewardAmount = settings.courseAmount;
    } else {
      rewardAmount = settings.defaultAmount;
    }

    let isProductEligible = isTypeEligible;

    // Check category-level override and product eligibility in a consolidated lookup
    try {
      const purchaseRecord = await tx.purchase.findUnique({
        where: { id: purchaseId },
        select: { productId: true, productType: true },
      });
      if (purchaseRecord?.productId) {
        if (purchaseRecord.productType === "COURSE") {
          const course = await tx.course.findFirst({
            where: { OR: [{ id: purchaseRecord.productId }, { slug: purchaseRecord.productId }] },
            include: { category: true },
          });
          if (course?.category?.referralAmount) {
            rewardAmount = Number(course.category.referralAmount);
          }
        } else if (purchaseRecord.productType === "EBOOK") {
          const ebook = await tx.ebook.findFirst({
            where: { OR: [{ id: purchaseRecord.productId }, { slug: purchaseRecord.productId }] },
            include: { category: true },
          });
          if (ebook?.category?.referralAmount) {
            rewardAmount = Number(ebook.category.referralAmount);
          }
        } else if (purchaseRecord.productType === "STRATEGY") {
          const strategy = await tx.strategy.findFirst({
            where: { OR: [{ id: purchaseRecord.productId }, { slug: purchaseRecord.productId }] },
            select: { category: true },
          });
          if (strategy?.category) {
            const matchedCat = await tx.category.findFirst({
              where: {
                active: true,
                OR: [
                  { name: { equals: strategy.category, mode: "insensitive" } },
                  { slug: strategy.category.toLowerCase().trim() },
                ],
              },
              select: { referralAmount: true },
            });
            if (matchedCat?.referralAmount) {
              rewardAmount = Number(matchedCat.referralAmount);
            }
          }
        }

        const eligibility = await tx.referralEligibility.findUnique({
          where: { productId: purchaseRecord.productId },
        });
        if (eligibility) {
          if (!eligibility.eligible) {
            isProductEligible = false;
            rewardAmount = 0;
          } else if (eligibility.rewardOverride) {
            rewardAmount = Number(eligibility.rewardOverride);
          }
        }
      }
    } catch {}

    // Strict Margin Guardrail: Referral commission can NEVER exceed the actual collected amount paid
    rewardAmount = isProductEligible ? Math.max(0, Math.min(rewardAmount, finalPrice)) : 0;

    // Serialize all ledger credits/reversals/withdrawals for this referrer on their User row
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${referrer.id} FOR UPDATE`;

    // Re-check inside lock so parallel fulfillment/reconciliation retries never double-credit
    const postLockLedger = await tx.earningsLedger.findFirst({
      where: {
        referenceId: purchaseId,
        type: { in: [LedgerType.CREDIT, LedgerType.CREDIT_REVERSAL] },
      },
      select: { id: true },
    });
    if (postLockLedger) return;

    const postLockReferral = await tx.referral.findUnique({
      where: { referredUserId: buyerId },
    });
    if (
      postLockReferral &&
      (postLockReferral.status === ReferralStatus.REWARDED ||
        postLockReferral.status === ReferralStatus.REVERSED ||
        postLockReferral.status === ReferralStatus.INELIGIBLE)
    ) {
      return;
    }

    // If paid purchase completed cleanly but is ineligible or yields ₹0 rounded commission
    // (e.g., heavily coupon-discounted ₹1 checkout or ReferralEligibility=false),
    // record INELIGIBLE linked to the qualifying purchase instead of leaving Referral stuck PENDING forever.
    if (!isProductEligible || rewardAmount <= 0) {
      if (postLockReferral) {
        await tx.referral.update({
          where: { id: postLockReferral.id },
          data: {
            purchaseId,
            rewardAmount: new Decimal(0),
            commissionRate: new Decimal(percent),
            commissionableAmount: new Decimal(finalPrice),
            status: ReferralStatus.INELIGIBLE,
          },
        });
      } else {
        await tx.referral.create({
          data: {
            referrerId: referrer.id,
            referredUserId: buyerId,
            purchaseId,
            rewardAmount: new Decimal(0),
            commissionRate: new Decimal(percent),
            commissionableAmount: new Decimal(finalPrice),
            status: ReferralStatus.INELIGIBLE,
          },
        });
      }
      return;
    }

    // Create or update referral record atomically with snapshot metadata
    if (postLockReferral) {
      await tx.referral.update({
        where: { id: postLockReferral.id },
        data: {
          purchaseId,
          rewardAmount: new Decimal(rewardAmount),
          commissionRate: new Decimal(percent),
          commissionableAmount: new Decimal(finalPrice),
          status: ReferralStatus.REWARDED,
          rewardedAt: new Date(),
        },
      });
    } else {
      await tx.referral.create({
        data: {
          referrerId: referrer.id,
          referredUserId: buyerId,
          purchaseId,
          rewardAmount: new Decimal(rewardAmount),
          commissionRate: new Decimal(percent),
          commissionableAmount: new Decimal(finalPrice),
          status: ReferralStatus.REWARDED,
          rewardedAt: new Date(),
        },
      });
    }

    // Credit referrer's earnings ledger
    await creditEarnings(
      referrer.id,
      rewardAmount,
      `Referral reward from ${buyer.name}'s first eligible purchase`,
      purchaseId,
      tx
    );

    // Notify referrer
    await tx.notification.create({
      data: {
        userId: referrer.id,
        title: "Referral Reward Credited! 💰",
        message: `You earned ₹${rewardAmount} because ${buyer.name} completed their first eligible purchase!`,
        type: NotificationType.REFERRAL,
      },
    });
  };

  if (externalTx) {
    await executeReward(externalTx);
  } else {
    await prisma.$transaction(
      async (tx) => {
        await executeReward(tx);
      },
      {
        maxWait: 5000,
        timeout: 15000,
      }
    );
  }
}

/**
 * Idempotently reconciles referral accounting for a single PAID purchase.
 * Safe to call repeatedly on webhook retries or verification callbacks after
 * a transient referral-accounting failure.
 */
export async function reconcileReferralForPurchase(purchaseId: string): Promise<boolean> {
  const purchase = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    select: {
      id: true,
      userId: true,
      productType: true,
      finalPrice: true,
      paymentStatus: true,
      user: {
        select: {
          referredById: true,
          referralReceived: {
            select: { status: true },
          },
        },
      },
    },
  });

  if (!purchase || purchase.paymentStatus !== "PAID") return false;
  if (!purchase.user?.referredById || purchase.user.referredById === purchase.userId) return false;

  const existingStatus = purchase.user.referralReceived?.status;
  if (
    existingStatus === ReferralStatus.REWARDED ||
    existingStatus === ReferralStatus.REVERSED ||
    existingStatus === ReferralStatus.INELIGIBLE
  ) {
    return false;
  }

  const finalPrice = Number(purchase.finalPrice);
  if (finalPrice <= 0) return false;

  const existingLedger = await prisma.earningsLedger.findFirst({
    where: {
      referenceId: purchase.id,
      type: { in: [LedgerType.CREDIT, LedgerType.CREDIT_REVERSAL] },
    },
    select: { id: true },
  });
  if (existingLedger) return false;

  await processReferralReward(
    purchase.userId,
    purchase.id,
    purchase.productType,
    finalPrice
  );

  const rewardedNow = await prisma.earningsLedger.findFirst({
    where: { referenceId: purchase.id, type: LedgerType.CREDIT },
    select: { id: true },
  });

  if (rewardedNow) {
    await prisma.auditLog
      .create({
        data: {
          userId: purchase.userId,
          action: "REFERRAL_REWARD_RECONCILED",
          entityType: "Purchase",
          entityId: purchase.id,
          metadata: JSON.stringify({ ledgerId: rewardedNow.id }),
        },
      })
      .catch(() => {});
    return true;
  }

  return false;
}

/**
 * Scans PAID purchases whose referred buyers still have unrewarded referrals
 * and idempotently reconciles any missing referral commissions.
 */
export async function reconcilePendingReferrals(limit = 50): Promise<{
  scanned: number;
  reconciled: number;
}> {
  const candidates = await prisma.purchase.findMany({
    where: {
      paymentStatus: "PAID",
      finalPrice: { gt: 0 },
      user: {
        referredById: { not: null },
        OR: [
          { referralReceived: null },
          { referralReceived: { status: ReferralStatus.PENDING } },
        ],
      },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let reconciled = 0;
  for (const c of candidates) {
    try {
      const didReconcile = await reconcileReferralForPurchase(c.id);
      if (didReconcile) reconciled++;
    } catch (err) {
      console.error("Failed reconciling referral for purchase:", c.id, err);
    }
  }

  return { scanned: candidates.length, reconciled };
}

export async function reverseReferralReward(purchaseId: string, externalTx?: any) {
  const executeReversal = async (tx: any) => {
    const initialReferral = await tx.referral.findUnique({
      where: { purchaseId },
      select: { id: true, referrerId: true, status: true },
    });

    if (!initialReferral || initialReferral.status !== ReferralStatus.REWARDED) return;

    // Lock referrer User row first to serialize reversal against concurrent withdrawals
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${initialReferral.referrerId} FOR UPDATE`;

    const referral = await tx.referral.findUnique({
      where: { purchaseId },
      include: {
        referrer: { select: { id: true, name: true } },
        referredUser: { select: { name: true } },
      },
    });

    if (!referral || referral.status !== ReferralStatus.REWARDED) return;

    // Duplicate check under exclusive lock: ensure we haven't already reversed this purchase
    const existingReversal = await tx.earningsLedger.findFirst({
      where: {
        referenceId: purchaseId,
        type: LedgerType.CREDIT_REVERSAL,
      },
    });
    if (existingReversal) return;

    const rewardAmount = Number(referral.rewardAmount);
    if (rewardAmount <= 0) return;

    // Mark referral as reversed
    await tx.referral.update({
      where: { id: referral.id },
      data: {
        status: ReferralStatus.REVERSED,
        reversedAt: new Date(),
      },
    });

    // Create a credit reversal in ledger (negative)
    await tx.earningsLedger.create({
      data: {
        userId: referral.referrerId,
        type: LedgerType.CREDIT_REVERSAL,
        amount: new Decimal(-rewardAmount),
        description: `Referral reward reversed (refunded purchase by ${referral.referredUser.name})`,
        referenceId: purchaseId,
      },
    });

    // Notify referrer
    await tx.notification.create({
      data: {
        userId: referral.referrerId,
        title: "Referral Reward Reversed ⚠️",
        message: `₹${rewardAmount} referral commission was reversed due to a refund by ${referral.referredUser.name}.`,
        type: NotificationType.REFERRAL,
      },
    });
  };

  if (externalTx) {
    await executeReversal(externalTx);
  } else {
    await prisma.$transaction(async (tx) => {
      await executeReversal(tx);
    });
  }
}

// ============================================================
// PURCHASE HELPERS
// ============================================================

export async function hasPurchased(
  userId: string,
  productIdOrSlug: string
): Promise<boolean> {
  if (!userId || !productIdOrSlug) return false;

  try {
    // 1. Direct match in Prisma by productId
    const directPurchase = await prisma.purchase.findFirst({
      where: {
        userId,
        paymentStatus: "PAID",
        productId: productIdOrSlug,
      },
    });
    if (directPurchase) return true;

    // 2. Resolve Course, Ebook, or Strategy to cross-match id and slug
    const [course, ebook, strategy] = await Promise.all([
      prisma.course.findFirst({
        where: { OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }] },
        select: { id: true, slug: true },
      }),
      prisma.ebook.findFirst({
        where: { OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }] },
        select: { id: true, slug: true },
      }),
      prisma.strategy.findFirst({
        where: { OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }] },
        select: { id: true, slug: true },
      }),
    ]);

    const targetProductIds: string[] = [];
    if (course) {
      targetProductIds.push(course.id, course.slug);
    }
    if (ebook) {
      targetProductIds.push(ebook.id, ebook.slug);
    }
    if (strategy) {
      targetProductIds.push(strategy.id, strategy.slug);
    }

    if (targetProductIds.length > 0) {
      const resolvedPurchase = await prisma.purchase.findFirst({
        where: {
          userId,
          productId: { in: targetProductIds },
          paymentStatus: "PAID",
        },
      });
      if (resolvedPurchase) return true;
    }
  } catch {}

  // In non-production, check local dev-store
  if (process.env.NODE_ENV !== "production") {
    try {
      const { hasUserPurchased } = await import("@/lib/dev-store");
      if (hasUserPurchased(userId, productIdOrSlug)) return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function checkProductEntitlement({
  userId,
  productIdOrSlug,
  productType,
  userRole,
}: {
  userId?: string | null;
  productIdOrSlug: string;
  productType: "COURSE" | "EBOOK" | "STRATEGY";
  userRole?: string | null;
}): Promise<{ hasAccess: boolean; reason?: string; isFree?: boolean }> {
  // 1. Session check: Anonymous users have no access to protected content
  if (!userId) {
    return { hasAccess: false, reason: "UNAUTHENTICATED" };
  }

  // 1b. Block archived or deleted accounts from accessing protected content even with cached tokens
  try {
    const dbAccount = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (
      dbAccount?.email &&
      (dbAccount.email.toLowerCase().endsWith("@demo-reset.tradegin.invalid") ||
        dbAccount.email.toLowerCase().endsWith("@released.tradegin.invalid"))
    ) {
      return { hasAccess: false, reason: "ARCHIVED_ACCOUNT" };
    }
  } catch {}

  // 2. Admin privilege: platform admins can review content for compliance and moderation
  if (userRole === "ADMIN") {
    return { hasAccess: true, reason: "ADMIN_OVERRIDE" };
  }

  // 3. Check for explicitly free products in PostgreSQL (Must be active === true and price <= 0)
  try {
    if (productType === "COURSE") {
      const course = await prisma.course.findFirst({
        where: {
          OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }],
          active: true,
        },
        select: { id: true, slug: true, price: true, active: true },
      });
      if (course && course.active === true && Number(course.price) <= 0) {
        return { hasAccess: true, isFree: true, reason: "FREE_PRODUCT" };
      }
    } else if (productType === "EBOOK") {
      const ebook = await prisma.ebook.findFirst({
        where: {
          OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }],
          active: true,
        },
        select: { id: true, slug: true, price: true, active: true },
      });
      if (ebook && ebook.active === true && Number(ebook.price) <= 0) {
        return { hasAccess: true, isFree: true, reason: "FREE_PRODUCT" };
      }
    } else if (productType === "STRATEGY") {
      const strategy = await prisma.strategy.findFirst({
        where: {
          OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }],
          active: true,
        },
        select: { id: true, slug: true, price: true, active: true },
      });
      if (strategy && strategy.active === true && Number(strategy.price) <= 0) {
        return { hasAccess: true, isFree: true, reason: "FREE_PRODUCT" };
      }
    }
  } catch {}

  // 4. In non-production, check for free dev products (Must be active !== false and price <= 0)
  if (process.env.NODE_ENV !== "production") {
    try {
      const { getDevCourseById, getDevCourseBySlug, getDevEbookById, getDevEbookBySlug } =
        await import("@/lib/dev-store");
      if (productType === "COURSE") {
        const devC = getDevCourseById(productIdOrSlug) || getDevCourseBySlug(productIdOrSlug);
        if (devC && devC.active !== false && Number(devC.price) <= 0) {
          return { hasAccess: true, isFree: true, reason: "FREE_PRODUCT" };
        }
      } else {
        const devEb = getDevEbookById(productIdOrSlug) || getDevEbookBySlug(productIdOrSlug);
        if (devEb && devEb.active !== false && Number(devEb.price) <= 0) {
          return { hasAccess: true, isFree: true, reason: "FREE_PRODUCT" };
        }
      }
    } catch {}
  }

  // 5. Verify durable paid purchase
  const purchased = await hasPurchased(userId, productIdOrSlug);
  if (purchased) {
    return { hasAccess: true, reason: "VERIFIED_PURCHASE" };
  }

  return { hasAccess: false, reason: "NOT_ENROLLED" };
}

// ============================================================
// AUDIT LOG
// ============================================================

export async function createAuditLog({
  userId,
  action,
  entityType,
  entityId,
  metadata,
}: {
  userId?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}) {
  return prisma.auditLog.create({
    data: {
      userId,
      action,
      entityType,
      entityId,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    },
  });
}

// ============================================================
// WITHDRAWAL HELPERS
// ============================================================

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const MAX_SINGLE_WITHDRAWAL = 100000;
const PAYOUT_REF_REGEX = /^[A-Za-z0-9][A-Za-z0-9/_-]{5,63}$/;
const PLACEHOLDER_REF_REGEX = /^(test|dummy|pending|none|null|undefined|na|n\/a|placeholder|upi\/test|0+)$/i;

export function maskUpiId(upiId: string): string {
  const parts = String(upiId || "").trim().split("@");
  if (parts.length !== 2) return "***";
  const [handle, provider] = parts;
  if (handle.length <= 2) return `${handle[0] || "*"}***@${provider}`;
  return `${handle.slice(0, 2)}***${handle.length > 4 ? handle.slice(-1) : ""}@${provider}`;
}

export function isValidPayoutReference(ref?: string | null): {
  valid: boolean;
  cleaned?: string;
  error?: string;
} {
  const cleaned = String(ref || "").trim();
  if (!cleaned) {
    return { valid: false, error: "Payment reference / UTR is required after completing the payout." };
  }
  if (!PAYOUT_REF_REGEX.test(cleaned)) {
    return {
      valid: false,
      error: "Payment reference must be 6–64 alphanumeric characters (letters, digits, /, -, _).",
    };
  }
  if (PLACEHOLDER_REF_REGEX.test(cleaned) || /^(.)\1+$/.test(cleaned)) {
    return {
      valid: false,
      error: "Placeholder payment references are rejected. Enter the actual bank/UPI UTR.",
    };
  }
  return { valid: true, cleaned };
}

export async function isWithdrawalsEnabled(): Promise<boolean> {
  try {
    const flag = await getSetting("withdrawals_enabled", "false");
    return flag === "true";
  } catch {
    return false;
  }
}

export async function requestWithdrawal(
  userId: string,
  amount: number,
  upiId: string
): Promise<{ success: boolean; error?: string; code?: string; withdrawal?: any }> {
  let reqDecimal: Decimal;
  try {
    reqDecimal = new Decimal(String(amount));
  } catch {
    return {
      success: false,
      code: "INVALID_AMOUNT",
      error: "Amount must be a valid number.",
    };
  }
  if (!Number.isFinite(amount) || amount <= 0 || reqDecimal.decimalPlaces() > 2) {
    return {
      success: false,
      code: "INVALID_AMOUNT",
      error: "Amount must be a positive number with at most 2 decimal places.",
    };
  }

  if (amount > MAX_SINGLE_WITHDRAWAL) {
    return {
      success: false,
      code: "EXCEEDS_MAX_LIMIT",
      error: `Maximum single withdrawal request is ₹${MAX_SINGLE_WITHDRAWAL}.`,
    };
  }

  const normalizedUpi = String(upiId || "").trim().toLowerCase();
  if (!UPI_REGEX.test(normalizedUpi)) {
    return {
      success: false,
      code: "INVALID_UPI",
      error: "Invalid UPI ID format (e.g., name@okhdfcbank).",
    };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // 1. Pessimistic row-level lock on User record to serialize concurrent withdrawal attempts
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

        if (typeof tx.user?.findUnique === "function") {
          const lockedUser = await tx.user.findUnique({
            where: { id: userId },
            select: { email: true },
          });
          if (
            !lockedUser ||
            lockedUser.email.toLowerCase().endsWith("@demo-reset.tradegin.invalid") ||
            lockedUser.email.toLowerCase().endsWith("@released.tradegin.invalid")
          ) {
            throw new Error("ARCHIVED_OR_MISSING_USER: Account is archived or inactive.");
          }
        }

        // 2. Read minimum withdrawal threshold consistently inside the transaction
        const minSetting = await tx.platformSetting.findUnique({
          where: { key: "min_withdrawal_amount" },
        });
        const parsedMin = parseFloat(minSetting?.value ?? "500");
        const minAmount = Number.isFinite(parsedMin) && parsedMin > 0 ? parsedMin : 500;

        if (amount < minAmount) {
          throw new Error(`BELOW_MINIMUM: Minimum withdrawal amount is ₹${minAmount}`);
        }

        // 3. Reject duplicate concurrent/active payout requests for the same user
        const activeRequest = await tx.withdrawal.findFirst({
          where: {
            userId,
            status: {
              in: [WithdrawalStatus.PENDING, WithdrawalStatus.APPROVED, WithdrawalStatus.PROCESSING],
            },
          },
          select: { id: true, status: true, amount: true },
        });
        if (activeRequest) {
          throw new Error(
            `DUPLICATE_ACTIVE_WITHDRAWAL: You already have a ${activeRequest.status.toLowerCase()} withdrawal request of ₹${Number(activeRequest.amount)}.`
          );
        }

        // 4. Compute net withdrawable balance under exclusive user lock using exact Decimal math
        const ledgerSum = await tx.earningsLedger.aggregate({
          where: { userId },
          _sum: { amount: true },
        });
        const balanceDecimal = new Decimal(ledgerSum._sum.amount ?? 0);
        const currentBalance = Number(balanceDecimal.toFixed(2));

        if (balanceDecimal.lessThanOrEqualTo(0) || reqDecimal.greaterThan(balanceDecimal)) {
          throw new Error(`INSUFFICIENT_BALANCE: Available: ₹${Math.max(0, currentBalance)}`);
        }

        const maskedUpi = maskUpiId(normalizedUpi);

        // 5. Create PENDING withdrawal record
        const withdrawal = await tx.withdrawal.create({
          data: {
            userId,
            amount: reqDecimal,
            upiId: normalizedUpi,
            status: WithdrawalStatus.PENDING,
          },
        });

        // 6. Atomically reserve funds with negative DEBIT ledger entry
        const debit = await tx.earningsLedger.create({
          data: {
            userId,
            type: LedgerType.DEBIT,
            amount: reqDecimal.negated(),
            description: `Withdrawal request #${withdrawal.id} to ${maskedUpi}`,
            referenceId: withdrawal.id,
          },
        });

        // 7. Link debit entry to withdrawal
        const updatedWithdrawal = await tx.withdrawal.update({
          where: { id: withdrawal.id },
          data: { ledgerDebitId: debit.id },
        });

        // 8. Immutable financial audit trail (never log raw full UPI)
        await tx.auditLog.create({
          data: {
            userId,
            action: "WITHDRAWAL_REQUESTED",
            entityType: "Withdrawal",
            entityId: withdrawal.id,
            metadata: JSON.stringify({
              amount,
              maskedUpi,
              ledgerDebitId: debit.id,
              balanceBefore: currentBalance,
              balanceAfter: Number((currentBalance - amount).toFixed(2)),
            }),
          },
        });

        await tx.notification.create({
          data: {
            userId,
            title: "Withdrawal Request Submitted",
            message: `Your withdrawal request of ₹${amount} to ${maskedUpi} has been queued for administrator review.`,
            type: NotificationType.WITHDRAWAL,
          },
        });

        return updatedWithdrawal;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );

    return { success: true, withdrawal: result };
  } catch (err: any) {
    const msg = err?.message || "";
    if (msg.startsWith("ARCHIVED_OR_MISSING_USER:")) {
      return {
        success: false,
        code: "ARCHIVED_ACCOUNT",
        error: msg.slice("ARCHIVED_OR_MISSING_USER:".length).trim(),
      };
    }
    if (msg.startsWith("BELOW_MINIMUM:")) {
      return { success: false, code: "BELOW_MINIMUM", error: msg.slice("BELOW_MINIMUM:".length).trim() };
    }
    if (msg.startsWith("DUPLICATE_ACTIVE_WITHDRAWAL:")) {
      return {
        success: false,
        code: "DUPLICATE_ACTIVE_WITHDRAWAL",
        error: msg.slice("DUPLICATE_ACTIVE_WITHDRAWAL:".length).trim(),
      };
    }
    if (msg.startsWith("INSUFFICIENT_BALANCE:")) {
      return {
        success: false,
        code: "INSUFFICIENT_BALANCE",
        error: `Insufficient balance. ${msg.slice("INSUFFICIENT_BALANCE:".length).trim()}`,
      };
    }
    throw err;
  }
}

export type AdminWithdrawalAction =
  | "APPROVE"
  | "MARK_INITIATED"
  | "MARK_PAID"
  | "REJECT"
  | "FLAG_EXCEPTION"
  | "RECONCILE_RELEASE";

export async function processAdminWithdrawalAction({
  withdrawalId,
  adminUserId,
  action,
  reference,
  reason,
  reconciliationRef,
  bankVerifiedFailed,
}: {
  withdrawalId: string;
  adminUserId: string;
  action: AdminWithdrawalAction;
  reference?: string;
  reason?: string;
  reconciliationRef?: string;
  bankVerifiedFailed?: boolean;
}): Promise<{
  success: boolean;
  statusCode: number;
  code?: string;
  error?: string;
  message?: string;
  withdrawal?: any;
}> {
  if (!withdrawalId || !adminUserId) {
    return { success: false, statusCode: 400, code: "INVALID_PARAMS", error: "Missing withdrawalId or adminUserId." };
  }

  return prisma.$transaction(
    async (tx) => {
      // 1. Lock Withdrawal row exclusively
      await tx.$queryRaw`SELECT id FROM "Withdrawal" WHERE id = ${withdrawalId} FOR UPDATE`;

      const withdrawal = await tx.withdrawal.findUnique({
        where: { id: withdrawalId },
      });

      if (!withdrawal) {
        return { success: false, statusCode: 404, code: "NOT_FOUND", error: "Withdrawal request not found" };
      }

      // 2. Enforce separation of duties (prevent self-approval/self-payment/self-rejection)
      if (withdrawal.userId === adminUserId) {
        return {
          success: false,
          statusCode: 403,
          code: "SELF_APPROVAL_FORBIDDEN",
          error: "Administrators cannot approve, mark paid, or reject their own withdrawal requests.",
        };
      }

      // 3. Lock target user row to serialize ledger balance changes
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${withdrawal.userId} FOR UPDATE`;

      const maskedUpi = maskUpiId(withdrawal.upiId);
      const numericAmount = Number(withdrawal.amount);

      if (action === "APPROVE") {
        if (withdrawal.status === WithdrawalStatus.APPROVED) {
          return {
            success: false,
            statusCode: 409,
            code: "ALREADY_APPROVED",
            error: "Withdrawal has already been approved and is awaiting payout confirmation.",
          };
        }
        if (withdrawal.status !== WithdrawalStatus.PENDING) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_STATE_TRANSITION",
            error: `Cannot approve withdrawal from ${withdrawal.status} state.`,
          };
        }

        // Prevent payout approval if a subsequent refund/clawback put the user's ledger into deficit
        const currentLedgerAgg = await tx.earningsLedger.aggregate({
          where: { userId: withdrawal.userId },
          _sum: { amount: true },
        });
        const netBalanceDecimal = new Decimal(currentLedgerAgg._sum.amount ?? 0);
        if (netBalanceDecimal.lessThan(0)) {
          const deficitAmt = Number(netBalanceDecimal.abs().toFixed(2));
          return {
            success: false,
            statusCode: 409,
            code: "REFUND_DEFICIT_DETECTED",
            error: `Cannot approve payout: user wallet has a negative ledger deficit of ₹${deficitAmt} (likely from a referral refund clawback). Reject this PENDING request to offset the deficit.`,
          };
        }

        const now = new Date();
        const updated = await tx.withdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.APPROVED,
            processedAt: withdrawal.processedAt ?? now,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: "WITHDRAWAL_APPROVED",
            entityType: "Withdrawal",
            entityId: withdrawalId,
            metadata: JSON.stringify({
              beneficiaryUserId: withdrawal.userId,
              amount: numericAmount,
              maskedUpi,
              previousStatus: withdrawal.status,
              newStatus: WithdrawalStatus.APPROVED,
            }),
          },
        });

        await tx.notification.create({
          data: {
            userId: withdrawal.userId,
            title: "Withdrawal Approved",
            message: `Your withdrawal request of ₹${numericAmount} to ${maskedUpi} has been approved and queued for manual UPI settlement.`,
            type: NotificationType.WITHDRAWAL,
          },
        });

        return {
          success: true,
          statusCode: 200,
          message: "Withdrawal approved. Record the bank/UPI UTR after completing the manual payout.",
          withdrawal: updated,
        };
      }

      if (action === "MARK_INITIATED") {
        if (withdrawal.status === WithdrawalStatus.PROCESSING) {
          return {
            success: false,
            statusCode: 409,
            code: "ALREADY_PROCESSING",
            error: "Withdrawal is already marked as initiated/processing.",
          };
        }
        if (withdrawal.status !== WithdrawalStatus.APPROVED) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_STATE_TRANSITION",
            error: "Only APPROVED withdrawals can be marked as payout initiated (PROCESSING).",
          };
        }

        const initNote = String(reason || reference || "Manual bank/UPI payout initiated").trim();
        if (initNote.length < 3) {
          return {
            success: false,
            statusCode: 400,
            code: "REASON_REQUIRED",
            error: "An initiation note or bank channel reference (at least 3 characters) is required.",
          };
        }

        const now = new Date();
        const updated = await tx.withdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.PROCESSING,
            processedAt: withdrawal.processedAt ?? now,
            adminNotes: initNote,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: "WITHDRAWAL_PAYOUT_INITIATED",
            entityType: "Withdrawal",
            entityId: withdrawalId,
            metadata: JSON.stringify({
              beneficiaryUserId: withdrawal.userId,
              amount: numericAmount,
              maskedUpi,
              note: initNote,
              previousStatus: withdrawal.status,
              newStatus: WithdrawalStatus.PROCESSING,
            }),
          },
        });

        return {
          success: true,
          statusCode: 200,
          message: "Withdrawal marked PROCESSING (bank payout initiated). Confirm UTR once settled or reconcile before releasing funds.",
          withdrawal: updated,
        };
      }

      if (action === "MARK_PAID") {
        if (withdrawal.status === WithdrawalStatus.COMPLETED) {
          return {
            success: false,
            statusCode: 409,
            code: "ALREADY_PAID",
            error: "Withdrawal has already been marked PAID.",
          };
        }
        if (
          withdrawal.status !== WithdrawalStatus.APPROVED &&
          withdrawal.status !== WithdrawalStatus.PROCESSING
        ) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_STATE_TRANSITION",
            error: `Withdrawal must be APPROVED before marking paid (current status: ${withdrawal.status}).`,
          };
        }

        const refCheck = isValidPayoutReference(reference);
        if (!refCheck.valid || !refCheck.cleaned) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_PAYOUT_REFERENCE",
            error: refCheck.error || "Invalid payout reference.",
          };
        }

        const duplicateRef = await tx.withdrawal.findFirst({
          where: {
            id: { not: withdrawalId },
            status: WithdrawalStatus.COMPLETED,
            adminNotes: refCheck.cleaned,
          },
          select: { id: true },
        });
        if (duplicateRef) {
          return {
            success: false,
            statusCode: 409,
            code: "DUPLICATE_PAYOUT_REFERENCE",
            error: "This UTR / payout reference has already been recorded for another withdrawal.",
          };
        }

        const now = new Date();
        const updated = await tx.withdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.COMPLETED,
            processedAt: withdrawal.processedAt ?? now,
            completedAt: now,
            adminNotes: refCheck.cleaned,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: "WITHDRAWAL_MARKED_PAID",
            entityType: "Withdrawal",
            entityId: withdrawalId,
            metadata: JSON.stringify({
              beneficiaryUserId: withdrawal.userId,
              amount: numericAmount,
              maskedUpi,
              payoutReference: refCheck.cleaned,
              previousStatus: withdrawal.status,
              newStatus: WithdrawalStatus.COMPLETED,
            }),
          },
        });

        await tx.notification.create({
          data: {
            userId: withdrawal.userId,
            title: "Withdrawal Paid Out! 💸",
            message: `Your referral payout of ₹${numericAmount} has been sent to ${maskedUpi}. UTR/Reference: ${refCheck.cleaned}`,
            type: NotificationType.WITHDRAWAL,
          },
        });

        return {
          success: true,
          statusCode: 200,
          message: `Withdrawal marked PAID with reference ${refCheck.cleaned}.`,
          withdrawal: updated,
        };
      }

      if (action === "FLAG_EXCEPTION") {
        if (withdrawal.status !== WithdrawalStatus.APPROVED) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_STATE_TRANSITION",
            error: "Only APPROVED withdrawals can be placed into reconciliation hold (PROCESSING).",
          };
        }

        const cleanReason = String(reason || "").trim();
        if (cleanReason.length < 3) {
          return {
            success: false,
            statusCode: 400,
            code: "REASON_REQUIRED",
            error: "A reconciliation note (at least 3 characters) is required.",
          };
        }

        const updated = await tx.withdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.PROCESSING,
            adminNotes: cleanReason,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: "WITHDRAWAL_FLAGGED_EXCEPTION",
            entityType: "Withdrawal",
            entityId: withdrawalId,
            metadata: JSON.stringify({
              beneficiaryUserId: withdrawal.userId,
              amount: numericAmount,
              reason: cleanReason,
              previousStatus: withdrawal.status,
              newStatus: WithdrawalStatus.PROCESSING,
            }),
          },
        });

        return {
          success: true,
          statusCode: 200,
          message: "Withdrawal placed in reconciliation hold (PROCESSING).",
          withdrawal: updated,
        };
      }

      if (action === "RECONCILE_RELEASE") {
        if (withdrawal.status === WithdrawalStatus.COMPLETED) {
          return {
            success: false,
            statusCode: 400,
            code: "CANNOT_REJECT_PAID",
            error: "Completed withdrawals cannot be released via reconciliation.",
          };
        }
        if (withdrawal.status === WithdrawalStatus.REJECTED) {
          return {
            success: false,
            statusCode: 409,
            code: "ALREADY_REJECTED",
            error: "Withdrawal has already been rejected/reconciled.",
          };
        }
        if (
          withdrawal.status !== WithdrawalStatus.APPROVED &&
          withdrawal.status !== WithdrawalStatus.PROCESSING
        ) {
          return {
            success: false,
            statusCode: 400,
            code: "INVALID_STATE_TRANSITION",
            error: "Use standard REJECT for PENDING withdrawals; RECONCILE_RELEASE applies only to APPROVED or PROCESSING withdrawals.",
          };
        }

        if (bankVerifiedFailed !== true) {
          return {
            success: false,
            statusCode: 400,
            code: "BANK_VERIFICATION_REQUIRED",
            error: "Explicit bank-statement verification confirmation (bankVerifiedFailed=true) is required before releasing reserved funds.",
          };
        }

        const refCheck = isValidPayoutReference(reconciliationRef);
        if (!refCheck.valid || !refCheck.cleaned) {
          return {
            success: false,
            statusCode: 400,
            code: "RECONCILIATION_REF_REQUIRED",
            error: refCheck.error || "A valid bank reconciliation/return reference (6–64 alphanumeric chars) is required.",
          };
        }

        const docReason = String(reason || "").trim();
        if (docReason.length < 12) {
          return {
            success: false,
            statusCode: 400,
            code: "RECONCILIATION_NOTES_REQUIRED",
            error: "Documented reconciliation findings (at least 12 characters) are required before releasing funds.",
          };
        }

        // Strictly require two distinct authorized administrators before releasing funds from an approved/initiated/uncertain payout
        const priorControlLogs = await tx.auditLog.findMany({
          where: {
            entityType: "Withdrawal",
            entityId: withdrawalId,
            action: {
              in: [
                "WITHDRAWAL_APPROVED",
                "WITHDRAWAL_PAYOUT_INITIATED",
                "WITHDRAWAL_FLAGGED_EXCEPTION",
              ],
            },
          },
          select: { userId: true, action: true },
        });
        const activeAdminCount = await tx.user.count({ where: { role: Role.ADMIN } });
        if (activeAdminCount < 2) {
          return {
            success: false,
            statusCode: 409,
            code: "DUAL_ADMIN_UNAVAILABLE",
            error: "Operational blocker: Two distinct administrators are required to authorize fund release from an approved, initiated, or uncertain payout. Leave this withdrawal on hold until a second administrator reviews it.",
          };
        }

        if (priorControlLogs.some((l) => l.userId === adminUserId)) {
          return {
            success: false,
            statusCode: 403,
            code: "DUAL_AUTHORIZATION_REQUIRED",
            error: "Dual-admin authorization required: a second distinct administrator must verify and release funds for a payout you approved, initiated, or flagged.",
          };
        }

        const existingReversal = await tx.earningsLedger.findFirst({
          where: {
            referenceId: withdrawalId,
            type: { in: [LedgerType.DEBIT_REVERSAL, LedgerType.CREDIT] },
          },
          select: { id: true },
        });
        if (existingReversal) {
          return {
            success: false,
            statusCode: 409,
            code: "ALREADY_REVERSED",
            error: "Reserved funds for this withdrawal were already released.",
          };
        }

        const now = new Date();
        const combinedNote = `[RECONCILED:${refCheck.cleaned}] ${docReason}`;
        const updated = await tx.withdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.REJECTED,
            processedAt: withdrawal.processedAt ?? now,
            adminNotes: combinedNote,
          },
        });

        const reversal = await tx.earningsLedger.create({
          data: {
            userId: withdrawal.userId,
            type: LedgerType.DEBIT_REVERSAL,
            amount: new Decimal(Math.abs(numericAmount)),
            description: `Withdrawal #${withdrawalId} reconciled failure (${refCheck.cleaned}) — reserved funds released`,
            referenceId: withdrawalId,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: "WITHDRAWAL_RECONCILED_RELEASE",
            entityType: "Withdrawal",
            entityId: withdrawalId,
            metadata: JSON.stringify({
              beneficiaryUserId: withdrawal.userId,
              releasedAmount: numericAmount,
              reversalLedgerId: reversal.id,
              reconciliationRef: refCheck.cleaned,
              reason: docReason,
              bankVerifiedFailed: true,
              previousStatus: withdrawal.status,
              newStatus: WithdrawalStatus.REJECTED,
              activeAdminCount,
              dualAdminVerified: true,
            }),
          },
        });

        await tx.notification.create({
          data: {
            userId: withdrawal.userId,
            title: "Withdrawal Closed After Reconciliation",
            message: `Your withdrawal request of ₹${numericAmount} could not be settled (${refCheck.cleaned}). Reserved funds have been returned to your TradeGin wallet.`,
            type: NotificationType.WITHDRAWAL,
          },
        });

        return {
          success: true,
          statusCode: 200,
          message: `Documented reconciliation recorded (${refCheck.cleaned}); reserved funds released back to user wallet.`,
          withdrawal: updated,
        };
      }

      // action === "REJECT" (strictly limited to PENDING withdrawals before payout authorization/initiation)
      if (withdrawal.status === WithdrawalStatus.REJECTED) {
        return {
          success: false,
          statusCode: 409,
          code: "ALREADY_REJECTED",
          error: "Withdrawal has already been rejected.",
        };
      }
      if (withdrawal.status === WithdrawalStatus.COMPLETED) {
        return {
          success: false,
          statusCode: 400,
          code: "CANNOT_REJECT_PAID",
          error: "Paid/completed withdrawals cannot be rejected.",
        };
      }
      if (
        withdrawal.status === WithdrawalStatus.APPROVED ||
        withdrawal.status === WithdrawalStatus.PROCESSING
      ) {
        return {
          success: false,
          statusCode: 409,
          code: "RECONCILIATION_REQUIRED",
          error: `Withdrawals in ${withdrawal.status} state may have an initiated or uncertain bank payout and cannot be rejected with an automatic balance reversal. Complete documented reconciliation (RECONCILE_RELEASE) first.`,
        };
      }

      const rejectReason = String(reason || "").trim();
      if (rejectReason.length < 3) {
        return {
          success: false,
          statusCode: 400,
          code: "REASON_REQUIRED",
          error: "Rejection reason (at least 3 characters) is required.",
        };
      }

      // Idempotent guard: ensure reserved funds have not already been released for this withdrawal
      const existingReversal = await tx.earningsLedger.findFirst({
        where: {
          referenceId: withdrawalId,
          type: { in: [LedgerType.DEBIT_REVERSAL, LedgerType.CREDIT] },
        },
        select: { id: true },
      });
      if (existingReversal) {
        return {
          success: false,
          statusCode: 409,
          code: "ALREADY_REVERSED",
          error: "Reserved funds for this withdrawal were already released.",
        };
      }

      const now = new Date();
      const updated = await tx.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: WithdrawalStatus.REJECTED,
          processedAt: withdrawal.processedAt ?? now,
          adminNotes: rejectReason,
        },
      });

      const reversal = await tx.earningsLedger.create({
        data: {
          userId: withdrawal.userId,
          type: LedgerType.DEBIT_REVERSAL,
          amount: new Decimal(Math.abs(numericAmount)),
          description: `Withdrawal #${withdrawalId} rejected — reserved funds released`,
          referenceId: withdrawalId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: adminUserId,
          action: "WITHDRAWAL_REJECTED",
          entityType: "Withdrawal",
          entityId: withdrawalId,
          metadata: JSON.stringify({
            beneficiaryUserId: withdrawal.userId,
            releasedAmount: numericAmount,
            reversalLedgerId: reversal.id,
            reason: rejectReason,
            previousStatus: withdrawal.status,
            newStatus: WithdrawalStatus.REJECTED,
          }),
        },
      });

      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          title: "Withdrawal Request Rejected",
          message: `Your withdrawal request of ₹${numericAmount} was rejected ("${rejectReason}"). The reserved funds remain available in your TradeGin wallet.`,
          type: NotificationType.WITHDRAWAL,
        },
      });

      return {
        success: true,
        statusCode: 200,
        message: "Withdrawal rejected and reserved funds released back to user wallet.",
        withdrawal: updated,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
}

export interface LedgerConsistencyReport {
  consistent: boolean;
  anomalies: string[];
  summary: {
    totalCredits: number;
    totalCreditReversals: number;
    netReferralAndManualCredits: number;
    totalWithdrawalDebits: number;
    totalWithdrawalDebitReversals: number;
    reservedActiveWithdrawals: number;
    settledCompletedWithdrawals: number;
    rawLedgerBalance: number;
    expectedAvailableBalance: number;
  };
}

/**
 * Verifies double-entry consistency across a user's referral credits, reversals,
 * pending/approved/processing/completed/rejected withdrawals, and net balance.
 */
export async function verifyUserLedgerConsistency(
  userId: string
): Promise<LedgerConsistencyReport> {
  const [ledgerRows, withdrawals] = await Promise.all([
    prisma.earningsLedger.findMany({
      where: { userId },
      select: { id: true, type: true, amount: true, referenceId: true },
    }),
    prisma.withdrawal.findMany({
      where: { userId },
      select: { id: true, amount: true, status: true, ledgerDebitId: true, adminNotes: true },
    }),
  ]);

  const anomalies: string[] = [];
  const withdrawalById = new Map(withdrawals.map((w) => [w.id, w]));

  let totalCredits = 0;
  let totalCreditReversals = 0;
  let totalNonWithdrawalDebits = 0;
  let totalWithdrawalDebits = 0;
  let totalWithdrawalDebitReversals = 0;
  let rawLedgerBalance = 0;

  for (const row of ledgerRows) {
    const amt = Number(row.amount);
    rawLedgerBalance += amt;

    if (row.type === LedgerType.CREDIT) {
      if (row.referenceId && withdrawalById.has(row.referenceId)) {
        // Legacy rejection refund stored as CREDIT before DEBIT_REVERSAL migration
        totalWithdrawalDebitReversals += Math.abs(amt);
      } else {
        totalCredits += amt;
      }
    } else if (row.type === LedgerType.CREDIT_REVERSAL) {
      totalCreditReversals += Math.abs(amt);
    } else if (row.type === LedgerType.DEBIT) {
      if (row.referenceId && withdrawalById.has(row.referenceId)) {
        totalWithdrawalDebits += Math.abs(amt);
      } else {
        totalNonWithdrawalDebits += Math.abs(amt);
      }
    } else if (row.type === LedgerType.DEBIT_REVERSAL) {
      totalWithdrawalDebitReversals += Math.abs(amt);
    }
  }

  let reservedActiveWithdrawals = 0;
  let settledCompletedWithdrawals = 0;

  for (const w of withdrawals) {
    const wAmount = Number(w.amount);
    const matchingDebits = ledgerRows.filter(
      (l) => l.referenceId === w.id && l.type === LedgerType.DEBIT
    );
    const matchingReversals = ledgerRows.filter(
      (l) =>
        l.referenceId === w.id &&
        (l.type === LedgerType.DEBIT_REVERSAL || l.type === LedgerType.CREDIT)
    );

    if (matchingDebits.length !== 1) {
      anomalies.push(
        `Withdrawal ${w.id} (${w.status}) expected 1 DEBIT entry, found ${matchingDebits.length}`
      );
    } else if (Math.abs(Math.abs(Number(matchingDebits[0].amount)) - wAmount) > 0.01) {
      anomalies.push(
        `Withdrawal ${w.id} DEBIT amount mismatch (${matchingDebits[0].amount} vs ${wAmount})`
      );
    }

    if (
      w.status === WithdrawalStatus.PENDING ||
      w.status === WithdrawalStatus.APPROVED ||
      w.status === WithdrawalStatus.PROCESSING
    ) {
      reservedActiveWithdrawals += wAmount;
      if (matchingReversals.length > 0) {
        anomalies.push(
          `Active withdrawal ${w.id} (${w.status}) unexpectedly has ${matchingReversals.length} reversal entry`
        );
      }
    } else if (w.status === WithdrawalStatus.COMPLETED) {
      settledCompletedWithdrawals += wAmount;
      if (matchingReversals.length > 0) {
        anomalies.push(
          `Completed withdrawal ${w.id} unexpectedly has ${matchingReversals.length} reversal entry`
        );
      }
      if (!w.adminNotes || !isValidPayoutReference(w.adminNotes).valid) {
        anomalies.push(`Completed withdrawal ${w.id} missing valid payout reference/UTR`);
      }
    } else if (w.status === WithdrawalStatus.REJECTED) {
      if (matchingReversals.length !== 1) {
        anomalies.push(
          `Rejected withdrawal ${w.id} expected 1 reversal entry, found ${matchingReversals.length}`
        );
      } else if (Math.abs(Number(matchingReversals[0].amount) - wAmount) > 0.01) {
        anomalies.push(
          `Rejected withdrawal ${w.id} reversal mismatch (${matchingReversals[0].amount} vs ${wAmount})`
        );
      }
    }
  }

  const netWithdrawalLedgerOutflow = totalWithdrawalDebits - totalWithdrawalDebitReversals;
  const expectedWithdrawalOutflow = reservedActiveWithdrawals + settledCompletedWithdrawals;
  if (Math.abs(netWithdrawalLedgerOutflow - expectedWithdrawalOutflow) > 0.01) {
    anomalies.push(
      `Withdrawal outflow mismatch: ledger=${netWithdrawalLedgerOutflow}, withdrawals=${expectedWithdrawalOutflow}`
    );
  }

  const netReferralAndManualCredits =
    totalCredits - totalCreditReversals - totalNonWithdrawalDebits;
  const expectedAvailableBalance = Number(
    (netReferralAndManualCredits - expectedWithdrawalOutflow).toFixed(2)
  );
  const roundedRaw = Number(rawLedgerBalance.toFixed(2));

  if (Math.abs(roundedRaw - expectedAvailableBalance) > 0.01) {
    anomalies.push(
      `Balance equation mismatch: rawLedgerBalance=${roundedRaw}, expected=${expectedAvailableBalance}`
    );
  }

  return {
    consistent: anomalies.length === 0,
    anomalies,
    summary: {
      totalCredits: Number(totalCredits.toFixed(2)),
      totalCreditReversals: Number(totalCreditReversals.toFixed(2)),
      netReferralAndManualCredits: Number(netReferralAndManualCredits.toFixed(2)),
      totalWithdrawalDebits: Number(totalWithdrawalDebits.toFixed(2)),
      totalWithdrawalDebitReversals: Number(totalWithdrawalDebitReversals.toFixed(2)),
      reservedActiveWithdrawals: Number(reservedActiveWithdrawals.toFixed(2)),
      settledCompletedWithdrawals: Number(settledCompletedWithdrawals.toFixed(2)),
      rawLedgerBalance: roundedRaw,
      expectedAvailableBalance,
    },
  };
}

