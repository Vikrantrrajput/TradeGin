import { prisma } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { NotificationType, LedgerType, ReferralStatus, WithdrawalStatus } from "@prisma/client";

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

  const ebookAmount = parseFloat(map.get("ebook_referral_amount") ?? "100") || 100;
  const courseAmount = parseFloat(map.get("course_referral_amount") ?? "1000") || 1000;
  const defaultAmount = parseFloat(map.get("referral_reward_amount") ?? "100") || 100;
  const minWithdrawal = parseFloat(map.get("min_withdrawal_amount") ?? "200") || 200;
  const commissionPercent = parseFloat(map.get("referral_commission_percent") ?? "10") || 10;
  const programEnabledRaw = map.get("referral_program_enabled") ?? "true";
  const eligibleTypesRaw = map.get("referral_eligible_types") ?? '["EBOOK", "COURSE"]';

  let eligibleTypes: string[] = ["EBOOK", "COURSE"];
  try {
    eligibleTypes = JSON.parse(eligibleTypesRaw);
  } catch {}

  const enabled = programEnabledRaw !== "false";

  return { ebookAmount, courseAmount, defaultAmount, minWithdrawal, eligibleTypes, commissionPercent, enabled };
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
  productType: "EBOOK" | "COURSE",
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

    // Check if this product type is eligible
    if (!settings.eligibleTypes.includes(productType)) return;

    // Check if referred user already generated a reward (one-time per referred user)
    const existingReferral = await tx.referral.findUnique({
      where: { referredUserId: buyerId },
    });

    if (existingReferral?.status === ReferralStatus.REWARDED) return;

    // Duplicate guard: check if ledger entry for this purchase already exists
    const existingCredit = await tx.earningsLedger.findFirst({
      where: {
        referenceId: purchaseId,
        type: LedgerType.CREDIT,
      },
    });
    if (existingCredit) return;

    // Get referrer (strict self-referral prevention guard)
    const referrer = await tx.user.findUnique({
      where: { id: buyer.referredById },
      select: { id: true, name: true },
    });
    if (!referrer || referrer.id === buyerId) return;

    // Determine reward amount: commission percent (default 10%)
    const percent = settings.commissionPercent || 10;
    let rewardAmount = Math.max(0, Math.round((finalPrice * percent) / 100));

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
        }

        const eligibility = await tx.referralEligibility.findUnique({
          where: { productId: purchaseRecord.productId },
        });
        if (eligibility) {
          // Strict Eligibility Guard: If marked ineligible, award zero referral reward
          if (!eligibility.eligible) {
            return;
          }
          if (eligibility.rewardOverride) {
            rewardAmount = Number(eligibility.rewardOverride);
          }
        }
      }
    } catch {}

    // Strict Margin Guardrail: Referral commission can NEVER exceed the actual collected amount paid
    rewardAmount = Math.max(0, Math.min(rewardAmount, finalPrice));

    if (rewardAmount <= 0) return;

    // Create or update referral record atomically with snapshot metadata
    if (existingReferral) {
      await tx.referral.update({
        where: { id: existingReferral.id },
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

export async function reverseReferralReward(purchaseId: string, externalTx?: any) {
  const executeReversal = async (tx: any) => {
    const referral = await tx.referral.findUnique({
      where: { purchaseId },
      include: {
        referrer: { select: { id: true, name: true } },
        referredUser: { select: { name: true } },
      },
    });

    if (!referral || referral.status !== ReferralStatus.REWARDED) return;

    // Duplicate check: ensure we haven't already reversed this purchase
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

    // 2. Resolve Course or Ebook to cross-match id and slug
    const [course, ebook] = await Promise.all([
      prisma.course.findFirst({
        where: { OR: [{ id: productIdOrSlug }, { slug: productIdOrSlug }] },
        select: { id: true, slug: true },
      }),
      prisma.ebook.findFirst({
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
  productType: "COURSE" | "EBOOK";
  userRole?: string | null;
}): Promise<{ hasAccess: boolean; reason?: string; isFree?: boolean }> {
  // 1. Session check: Anonymous users have no access to protected content
  if (!userId) {
    return { hasAccess: false, reason: "UNAUTHENTICATED" };
  }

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

export async function requestWithdrawal(
  userId: string,
  amount: number,
  upiId: string
): Promise<{ success: boolean; error?: string; withdrawal?: any }> {
  const minAmount = await getSettingNumber("min_withdrawal_amount", 500);

  if (amount < minAmount) {
    return { success: false, error: `Minimum withdrawal amount is ₹${minAmount}` };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Pessimistic row-level lock on User record to serialize concurrent withdrawal attempts for this user
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

      // 2. Compute available balance inside transaction under exclusive lock
      const ledgerSum = await tx.earningsLedger.aggregate({
        where: { userId },
        _sum: {
          amount: true,
        },
      });
      const currentBalance = Number(ledgerSum._sum.amount ?? 0);

      if (amount > currentBalance) {
        throw new Error(`INSUFFICIENT_BALANCE: Available: ₹${currentBalance}`);
      }

      // 3. Create pending withdrawal record
      const withdrawal = await tx.withdrawal.create({
        data: {
          userId,
          amount: new Decimal(amount),
          upiId,
          status: WithdrawalStatus.PENDING,
        },
      });

      // 4. Create signed debit ledger entry (negative)
      const debit = await tx.earningsLedger.create({
        data: {
          userId,
          type: LedgerType.DEBIT,
          amount: new Decimal(-Math.abs(amount)),
          description: `Withdrawal request #${withdrawal.id} to ${upiId}`,
          referenceId: withdrawal.id,
        },
      });

      // 5. Link ledger debit to withdrawal
      await tx.withdrawal.update({
        where: { id: withdrawal.id },
        data: { ledgerDebitId: debit.id },
      });

      return withdrawal;
    });

    return { success: true, withdrawal: result };
  } catch (err: any) {
    if (err.message && err.message.includes("INSUFFICIENT_BALANCE:")) {
      const msg = err.message.split("INSUFFICIENT_BALANCE:")[1].trim();
      return { success: false, error: `Insufficient balance. ${msg}` };
    }
    throw err;
  }
}

