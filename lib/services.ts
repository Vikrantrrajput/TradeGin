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
  const [ebookAmount, courseAmount, defaultAmount, minWithdrawal, eligibleTypesRaw] =
    await Promise.all([
      getSettingNumber("ebook_referral_amount", 100),
      getSettingNumber("course_referral_amount", 200),
      getSettingNumber("referral_reward_amount", 100),
      getSettingNumber("min_withdrawal_amount", 500),
      getSetting("referral_eligible_types", '["EBOOK"]'),
    ]);

  let eligibleTypes: string[] = ["EBOOK"];
  try {
    eligibleTypes = JSON.parse(eligibleTypesRaw);
  } catch {}

  return { ebookAmount, courseAmount, defaultAmount, minWithdrawal, eligibleTypes };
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
  referenceId?: string
) {
  return prisma.earningsLedger.create({
    data: {
      userId,
      type: LedgerType.CREDIT,
      amount: new Decimal(amount),
      description,
      referenceId,
    },
  });
}

export async function debitEarnings(
  userId: string,
  amount: number,
  description: string,
  referenceId?: string
) {
  return prisma.earningsLedger.create({
    data: {
      userId,
      type: LedgerType.DEBIT,
      amount: new Decimal(-amount), // stored as negative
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
  finalPrice: number
) {
  // Skip if free purchase
  if (finalPrice <= 0) return;

  const buyer = await prisma.user.findUnique({
    where: { id: buyerId },
    select: { referredById: true, name: true },
  });

  if (!buyer?.referredById) return;

  const settings = await getReferralSettings();

  // Check if this product type is eligible
  if (!settings.eligibleTypes.includes(productType)) return;

  // Prevent self-referral
  if (buyer.referredById === buyerId) return;

  // Check if referred user already generated a reward (one-time per referred user)
  const existingReferral = await prisma.referral.findUnique({
    where: { referredUserId: buyerId },
  });

  if (existingReferral?.status === ReferralStatus.REWARDED) return;

  // Get referrer
  const referrer = await prisma.user.findUnique({
    where: { id: buyer.referredById },
    select: { id: true, name: true },
  });
  if (!referrer) return;

  // Determine reward amount (check product-level override, then category, then type, then global)
  let rewardAmount = productType === "EBOOK" ? settings.ebookAmount : settings.courseAmount;

  // Check product-level override
  const eligibility = await prisma.referralEligibility.findUnique({
    where: { productId: purchaseId }, // will check by product later — simplified
  });
  if (eligibility?.rewardOverride) {
    rewardAmount = Number(eligibility.rewardOverride);
  }

  // Create or update referral record
  if (existingReferral) {
    await prisma.referral.update({
      where: { referredUserId: buyerId },
      data: {
        purchaseId,
        rewardAmount: new Decimal(rewardAmount),
        status: ReferralStatus.REWARDED,
        rewardedAt: new Date(),
      },
    });
  } else {
    await prisma.referral.create({
      data: {
        referrerId: referrer.id,
        referredUserId: buyerId,
        purchaseId,
        rewardAmount: new Decimal(rewardAmount),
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
    purchaseId
  );

  // Notify referrer
  await createNotification({
    userId: referrer.id,
    title: "Referral Reward Credited! 💰",
    message: `You earned ₹${rewardAmount} because ${buyer.name} completed their first eligible purchase!`,
    type: NotificationType.REFERRAL,
  });
}

export async function reverseReferralReward(purchaseId: string) {
  const referral = await prisma.referral.findUnique({
    where: { purchaseId },
    include: {
      referrer: { select: { id: true, name: true } },
      referredUser: { select: { name: true } },
    },
  });

  if (!referral || referral.status !== ReferralStatus.REWARDED) return;

  const rewardAmount = Number(referral.rewardAmount);

  await prisma.$transaction(async (tx) => {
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
  });

  // Notify referrer
  await createNotification({
    userId: referral.referrerId,
    title: "Referral Reward Reversed ⚠️",
    message: `₹${rewardAmount} referral commission was reversed due to a refund by ${referral.referredUser.name}.`,
    type: NotificationType.REFERRAL,
  });
}

// ============================================================
// PURCHASE HELPERS
// ============================================================

export async function hasPurchased(userId: string, productId: string): Promise<boolean> {
  const purchase = await prisma.purchase.findFirst({
    where: {
      userId,
      productId,
      paymentStatus: "PAID",
    },
  });
  return !!purchase;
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
  const balance = await getUserAvailableBalance(userId);
  const minAmount = await getSettingNumber("min_withdrawal_amount", 500);

  if (amount < minAmount) {
    return { success: false, error: `Minimum withdrawal amount is ₹${minAmount}` };
  }

  if (amount > balance) {
    return { success: false, error: `Insufficient balance. Available: ₹${balance}` };
  }

  const result = await prisma.$transaction(async (tx) => {
    const withdrawal = await tx.withdrawal.create({
      data: {
        userId,
        amount: new Decimal(amount),
        upiId,
        status: WithdrawalStatus.PENDING,
      },
    });

    const debit = await tx.earningsLedger.create({
      data: {
        userId,
        type: LedgerType.DEBIT,
        amount: new Decimal(-amount),
        description: `Withdrawal request #${withdrawal.id} to ${upiId}`,
        referenceId: withdrawal.id,
      },
    });

    await tx.withdrawal.update({
      where: { id: withdrawal.id },
      data: { ledgerDebitId: debit.id },
    });

    return withdrawal;
  });

  return { success: true, withdrawal: result };
}

