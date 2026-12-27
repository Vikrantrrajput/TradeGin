import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  StrategyDetailClient,
  PublicStrategyDetail,
} from "@/components/products/StrategyDetailClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getActiveStrategy(slugOrId: string): Promise<PublicStrategyDetail | null> {
  try {
    const dbStrategy = await prisma.strategy.findFirst({
      where: {
        active: true,
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
    });

    if (dbStrategy) {
      return {
        id: dbStrategy.id,
        title: dbStrategy.title,
        slug: dbStrategy.slug,
        category: dbStrategy.category || "Trading Strategy",
        winRate: dbStrategy.winRate || "Rule-Based",
        riskReward: dbStrategy.riskReward || "1:2+",
        market: dbStrategy.market || "Nifty & Bank Nifty",
        description: dbStrategy.description,
        rules: dbStrategy.rules || [],
        whatYouWillLearn: dbStrategy.whatYouWillLearn || [],
        difficulty: dbStrategy.difficulty,
        price: Number(dbStrategy.price ?? 0),
        coverImage: dbStrategy.coverImage || null,
        pages: dbStrategy.pages || null,
        hasPdf: Boolean(dbStrategy.fileKey),
        featured: dbStrategy.featured,
      };
    }
  } catch (err) {
    console.warn("Prisma strategy detail lookup error:", err);
  }

  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const strategy = await getActiveStrategy(slug);

  if (!strategy) {
    return { title: "Strategy Not Found" };
  }

  return {
    title: `${strategy.title} — TradeGin Strategy`,
    description: strategy.description.slice(0, 160),
  };
}

export default async function StrategyDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const strategy = await getActiveStrategy(slug);

  if (!strategy) {
    notFound();
  }

  return <StrategyDetailClient strategy={strategy} />;
}
