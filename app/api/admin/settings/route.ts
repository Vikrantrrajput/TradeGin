import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const settings = await prisma.platformSetting.findMany();
    const configMap: Record<string, string> = {};
    settings.forEach((s) => {
      configMap[s.key] = s.value;
    });

    return NextResponse.json({
      success: true,
      settings: {
        storeName: configMap["store_name"] || "TradeGin",
        supportEmail: configMap["support_email"] || "",
        supportPhone: configMap["support_phone"] || "",
        businessInfo: configMap["business_info"] || "TradeGin Digital Education Platform",
        referralProgramEnabled: configMap["referral_program_enabled"] !== "false",
        withdrawalsEnabled: configMap["withdrawals_enabled"] === "true",
        referralCommissionPercent: Number(configMap["referral_commission_percent"] || 10),
        ebookReferralAmount: Number(configMap["ebook_referral_amount"] || 100),
        courseReferralAmount: Number(configMap["course_referral_amount"] || 1000),
        minWithdrawalAmount: Number(configMap["min_withdrawal_amount"] || 200),
        policyPrivacyUrl: configMap["policy_privacy_url"] || "/privacy",
        policyTermsUrl: configMap["policy_terms_url"] || "/terms",
        policyRefundUrl: configMap["policy_refund_url"] || "/refund-policy",
      },
    });
  } catch (err) {
    if (process.env.NODE_ENV === "production") {
      console.error("Prisma settings query failed:", err);
      return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
    }
    console.warn("Prisma settings query skipped, using defaults:", err);
    return NextResponse.json({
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
        courseReferralAmount: 1000,
        minWithdrawalAmount: 200,
        policyPrivacyUrl: "/privacy",
        policyTermsUrl: "/terms",
        policyRefundUrl: "/refund-policy",
      },
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const body = await req.json();
    const {
      storeName,
      supportEmail,
      supportPhone,
      businessInfo,
      referralProgramEnabled,
      withdrawalsEnabled,
      referralCommissionPercent,
      ebookReferralAmount,
      courseReferralAmount,
      minWithdrawalAmount,
      policyPrivacyUrl,
      policyTermsUrl,
      policyRefundUrl,
    } = body;

    const updates: { key: string; value: string }[] = [];

    if (storeName !== undefined) updates.push({ key: "store_name", value: String(storeName).trim() });
    if (supportEmail !== undefined) updates.push({ key: "support_email", value: String(supportEmail).trim() });
    if (supportPhone !== undefined) updates.push({ key: "support_phone", value: String(supportPhone).trim() });
    if (businessInfo !== undefined) updates.push({ key: "business_info", value: String(businessInfo).trim() });
    if (referralProgramEnabled !== undefined) updates.push({ key: "referral_program_enabled", value: String(Boolean(referralProgramEnabled)) });
    if (withdrawalsEnabled !== undefined) updates.push({ key: "withdrawals_enabled", value: String(withdrawalsEnabled === true) });
    if (referralCommissionPercent !== undefined) updates.push({ key: "referral_commission_percent", value: String(referralCommissionPercent) });
    if (ebookReferralAmount !== undefined) updates.push({ key: "ebook_referral_amount", value: String(ebookReferralAmount) });
    if (courseReferralAmount !== undefined) updates.push({ key: "course_referral_amount", value: String(courseReferralAmount) });
    if (minWithdrawalAmount !== undefined) updates.push({ key: "min_withdrawal_amount", value: String(minWithdrawalAmount) });
    if (policyPrivacyUrl !== undefined) updates.push({ key: "policy_privacy_url", value: String(policyPrivacyUrl).trim() });
    if (policyTermsUrl !== undefined) updates.push({ key: "policy_terms_url", value: String(policyTermsUrl).trim() });
    if (policyRefundUrl !== undefined) updates.push({ key: "policy_refund_url", value: String(policyRefundUrl).trim() });

    try {
      for (const item of updates) {
        await prisma.platformSetting.upsert({
          where: { key: item.key },
          update: { value: item.value },
          create: { key: item.key, value: item.value },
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
            withdrawalsEnabled:
              withdrawalsEnabled !== undefined ? withdrawalsEnabled === true : undefined,
          }),
        },
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma settings save failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to save settings" }, { status: 503 });
      }
      console.warn("DB offline for settings save, returning optimistic response:", dbError);
    }

    return NextResponse.json({
      success: true,
      message: "Platform settings updated successfully",
    });
  } catch (error) {
    console.error("Save settings error:", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
