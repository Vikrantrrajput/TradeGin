import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const strategies = await prisma.strategy.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });

    const formatted = strategies.map((s) => ({
      id: s.id,
      title: s.title,
      slug: s.slug,
      category: s.category,
      timeframe: s.timeframe,
      winRate: s.winRate,
      riskReward: s.riskReward,
      market: s.market,
      description: s.description,
      rules: s.rules || [],
      whatYouWillLearn: s.whatYouWillLearn || [],
      indicatorBadge: s.indicatorBadge,
      difficulty: s.difficulty,
      price: Number(s.price ?? 0),
      coverImage: s.coverImage || null,
      pages: s.pages || null,
      hasPdf: Boolean(s.fileKey),
      featured: s.featured,
      active: s.active,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    return NextResponse.json({ success: true, strategies: formatted });
  } catch (err: unknown) {
    console.error("Public strategies fetch error:", err);
    return NextResponse.json({ success: true, strategies: [] });
  }
}

