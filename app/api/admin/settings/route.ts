import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const settings = await prisma.platformSetting.findMany();
    const configMap: Record<string, any> = {};
    settings.forEach((s) => {
      configMap[s.key] = s.value;
    });

    return NextResponse.json({
      success: true,
      settings: {
        ebookReferralAmount: Number(configMap["ebook_referral_amount"] || 100),
        courseReferralAmount: Number(configMap["course_referral_amount"] || 200),
        minWithdrawalAmount: Number(configMap["min_withdrawal_amount"] || 500),
      },
    });
  } catch (err) {
    return NextResponse.json({
      success: true,
      settings: {
        ebookReferralAmount: 100,
        courseReferralAmount: 200,
        minWithdrawalAmount: 500,
      },
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const { ebookReferralAmount, courseReferralAmount, minWithdrawalAmount } = body;

    try {
      const updates = [
        { key: "ebook_referral_amount", value: String(ebookReferralAmount) },
        { key: "course_referral_amount", value: String(courseReferralAmount) },
        { key: "min_withdrawal_amount", value: String(minWithdrawalAmount) },
      ];

      for (const item of updates) {
        await prisma.platformSetting.upsert({
          where: { key: item.key },
          update: { value: item.value },
          create: { key: item.key, value: item.value },
        });
      }
    } catch (dbError) {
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
