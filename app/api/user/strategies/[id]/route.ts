import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in to access this strategy." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Missing strategy identifier" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const entitlement = await checkProductEntitlement({
      userId: session.user.id,
      productIdOrSlug: id,
      productType: "STRATEGY",
      userRole: session.user.role,
    });

    if (!entitlement.hasAccess) {
      return NextResponse.json(
        { error: "Access denied. Purchase required to view this strategy." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const dbStrategy = await prisma.strategy.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        category: true,
        timeframe: true,
        winRate: true,
        riskReward: true,
        market: true,
        description: true,
        rules: true,
        whatYouWillLearn: true,
        indicatorBadge: true,
        difficulty: true,
        price: true,
        coverImage: true,
        fileKey: true,
        pages: true,
        active: true,
      },
    });

    if (!dbStrategy) {
      return NextResponse.json(
        { error: "Strategy not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      !dbStrategy.active &&
      entitlement.reason !== "VERIFIED_PURCHASE" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "This strategy is currently unpublished." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        success: true,
        entitlement: entitlement.reason,
        strategy: {
          id: dbStrategy.id,
          title: dbStrategy.title,
          slug: dbStrategy.slug,
          category: dbStrategy.category,
          timeframe: dbStrategy.timeframe,
          winRate: dbStrategy.winRate,
          riskReward: dbStrategy.riskReward,
          market: dbStrategy.market,
          description: dbStrategy.description,
          rules: dbStrategy.rules || [],
          whatYouWillLearn: dbStrategy.whatYouWillLearn || [],
          indicatorBadge: dbStrategy.indicatorBadge,
          difficulty: dbStrategy.difficulty,
          price: Number(dbStrategy.price ?? 0),
          coverImage: dbStrategy.coverImage || null,
          pages: dbStrategy.pages || null,
          hasPdf: Boolean(dbStrategy.fileKey),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Error retrieving protected strategy:", error);
    return NextResponse.json(
      { error: "Internal server error retrieving strategy" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
