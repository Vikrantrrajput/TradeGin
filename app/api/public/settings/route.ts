import { NextResponse } from "next/server";
import { getReferralSettings, getSetting, isWithdrawalsEnabled } from "@/lib/services";
import { isCoursesModuleEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [referralSettings, withdrawalsEnabled, storeName] = await Promise.all([
      getReferralSettings(),
      isWithdrawalsEnabled(),
      getSetting("store_name", "TradeGin").catch(() => "TradeGin"),
    ]);

    return NextResponse.json(
      {
        success: true,
        settings: {
          storeName: storeName || "TradeGin",
          minWithdrawalAmount: referralSettings.minWithdrawal,
          referralCommissionPercent: referralSettings.commissionPercent,
          ebookReferralAmount: referralSettings.ebookAmount,
          strategyReferralAmount: referralSettings.strategyAmount,
          courseReferralAmount: referralSettings.courseAmount,
          referralProgramEnabled: referralSettings.enabled,
          withdrawalsEnabled,
          coursesEnabled: isCoursesModuleEnabled(),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          Pragma: "no-cache",
        },
      }
    );
  } catch (err) {
    console.error("Public settings fetch error:", err);
    return NextResponse.json(
      {
        success: false,
        error: "Unable to load platform settings.",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
