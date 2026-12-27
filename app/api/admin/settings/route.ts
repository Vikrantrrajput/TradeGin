import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";

const adminSettingsSchema = z.object({
  storeName: z.string().trim().min(1, "Store name cannot be empty").max(120).optional(),
  supportEmail: z
    .union([z.literal(""), z.string().trim().email("Invalid support email").max(200)])
    .optional(),
  supportPhone: z.string().trim().max(40).optional(),
  businessInfo: z.string().trim().max(500).optional(),
  referralProgramEnabled: z.boolean().optional(),
  withdrawalsEnabled: z.boolean().optional(),
  referralCommissionPercent: z.coerce.number().finite().min(0).max(100).optional(),
  ebookReferralAmount: z.coerce.number().finite().min(0).max(100000).optional(),
  strategyReferralAmount: z
    .union([z.null(), z.literal(""), z.coerce.number().finite().min(0).max(100000)])
    .optional(),
  courseReferralAmount: z.coerce.number().finite().min(0).max(100000).optional(),
  minWithdrawalAmount: z.coerce.number().finite().min(10).max(100000).optional(),
  policyPrivacyUrl: z.string().trim().min(1).max(300).optional(),
  policyTermsUrl: z.string().trim().min(1).max(300).optional(),
  policyRefundUrl: z.string().trim().min(1).max(300).optional(),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const settings = await prisma.platformSetting.findMany();
    const configMap: Record<string, string> = {};
    settings.forEach((s) => {
      configMap[s.key] = s.value;
    });

    return NextResponse.json(
      {
        success: true,
        settings: {
          storeName: configMap["store_name"] || "TradeGin",
          supportEmail: configMap["support_email"] || "",
          supportPhone: configMap["support_phone"] || "",
          businessInfo: configMap["business_info"] || "TradeGin Digital Education Platform",
          referralProgramEnabled: configMap["referral_program_enabled"] !== "false",
          withdrawalsEnabled: configMap["withdrawals_enabled"] === "true",
          referralCommissionPercent:
            configMap["referral_commission_percent"] !== undefined
              ? Number(configMap["referral_commission_percent"])
              : 10,
          ebookReferralAmount:
            configMap["ebook_referral_amount"] !== undefined
              ? Number(configMap["ebook_referral_amount"])
              : 100,
          strategyReferralAmount:
            configMap["strategy_fixed_reward_fallback"] !== undefined &&
            configMap["strategy_fixed_reward_fallback"].trim() !== ""
              ? Number(configMap["strategy_fixed_reward_fallback"])
              : null,
          courseReferralAmount:
            configMap["course_referral_amount"] !== undefined
              ? Number(configMap["course_referral_amount"])
              : 1000,
          minWithdrawalAmount:
            configMap["min_withdrawal_amount"] !== undefined
              ? Number(configMap["min_withdrawal_amount"])
              : 500,
          policyPrivacyUrl: configMap["policy_privacy_url"] || "/privacy",
          policyTermsUrl: configMap["policy_terms_url"] || "/terms",
          policyRefundUrl: configMap["policy_refund_url"] || "/refund-policy",
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (process.env.NODE_ENV === "production") {
      console.error("Prisma settings query failed:", err);
      return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
    }
    console.warn("Prisma settings query skipped, using defaults:", err);
    return NextResponse.json(
      {
        success: true,
        settings: {
          storeName: "TradeGin",
          supportEmail: "",
          supportPhone: "",
          businessInfo: "TradeGin Digital Education Platform",
          referralProgramEnabled: true,
          withdrawalsEnabled: false,
          referralCommissionPercent: 10,
          ebookReferralAmount: 100,
          strategyReferralAmount: null,
          courseReferralAmount: 1000,
          minWithdrawalAmount: 500,
          policyPrivacyUrl: "/privacy",
          policyTermsUrl: "/terms",
          policyRefundUrl: "/refund-policy",
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = adminSettingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || "Invalid platform setting values";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const {
      storeName,
      supportEmail,
      supportPhone,
      businessInfo,
      referralProgramEnabled,
      withdrawalsEnabled,
      referralCommissionPercent,
      ebookReferralAmount,
      strategyReferralAmount,
      courseReferralAmount,
      minWithdrawalAmount,
      policyPrivacyUrl,
      policyTermsUrl,
      policyRefundUrl,
    } = parsed.data;

    const updates: { key: string; value: string }[] = [];
    const deletes: string[] = [];

    if (storeName !== undefined) updates.push({ key: "store_name", value: storeName });
    if (supportEmail !== undefined) updates.push({ key: "support_email", value: supportEmail });
    if (supportPhone !== undefined) updates.push({ key: "support_phone", value: supportPhone });
    if (businessInfo !== undefined) updates.push({ key: "business_info", value: businessInfo });
    if (referralProgramEnabled !== undefined) {
      updates.push({ key: "referral_program_enabled", value: String(Boolean(referralProgramEnabled)) });
    }
    if (withdrawalsEnabled !== undefined) {
      updates.push({ key: "withdrawals_enabled", value: String(withdrawalsEnabled === true) });
    }
    if (referralCommissionPercent !== undefined) {
      updates.push({ key: "referral_commission_percent", value: String(referralCommissionPercent) });
    }
    if (ebookReferralAmount !== undefined) {
      updates.push({ key: "ebook_referral_amount", value: String(ebookReferralAmount) });
    }
    if (strategyReferralAmount !== undefined) {
      if (strategyReferralAmount === null || strategyReferralAmount === "") {
        deletes.push("strategy_fixed_reward_fallback");
      } else {
        updates.push({
          key: "strategy_fixed_reward_fallback",
          value: String(strategyReferralAmount),
        });
      }
    }
    if (courseReferralAmount !== undefined) {
      updates.push({ key: "course_referral_amount", value: String(courseReferralAmount) });
    }
    if (minWithdrawalAmount !== undefined) {
      updates.push({ key: "min_withdrawal_amount", value: String(minWithdrawalAmount) });
    }
    if (policyPrivacyUrl !== undefined) updates.push({ key: "policy_privacy_url", value: policyPrivacyUrl });
    if (policyTermsUrl !== undefined) updates.push({ key: "policy_terms_url", value: policyTermsUrl });
    if (policyRefundUrl !== undefined) updates.push({ key: "policy_refund_url", value: policyRefundUrl });

    try {
      for (const item of updates) {
        await prisma.platformSetting.upsert({
          where: { key: item.key },
          update: { value: item.value },
          create: { key: item.key, value: item.value },
        });
      }
      if (deletes.length > 0) {
        await prisma.platformSetting.deleteMany({
          where: { key: { in: deletes } },
        });
      }
      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "PLATFORM_SETTINGS_UPDATED",
          entityType: "PlatformSetting",
          entityId: "platform",
          metadata: JSON.stringify({
            updatedKeys: updates.map((u) => u.key),
            deletedKeys: deletes,
            withdrawalsEnabled:
              withdrawalsEnabled !== undefined ? withdrawalsEnabled === true : undefined,
          }),
        },
      });
    } catch (dbError) {
      console.error("Prisma settings save failed:", dbError);
      return NextResponse.json({ error: "Database unavailable to save settings" }, { status: 503 });
    }

    return NextResponse.json(
      {
        success: true,
        message: "Platform settings updated successfully",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Save settings error:", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
