import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const createStrategySchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  slug: z.string().optional(),
  category: z.string().min(1, "Category is required"),
  timeframe: z.string().optional().nullable(),
  winRate: z.string().optional().nullable(),
  riskReward: z.string().optional().nullable(),
  market: z.string().optional().nullable(),
  description: z.string().min(10, "Description must be at least 10 characters"),
  rules: z.array(z.string()).optional().default([]),
  indicatorBadge: z.string().optional().nullable(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional().default("Intermediate"),
  active: z.boolean().optional().default(true),
  featured: z.boolean().optional().default(false),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const strategies = await prisma.strategy.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, strategies });
  } catch (err: any) {
    console.error("Admin strategies fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to load strategies" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createStrategySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let baseSlug = data.slug ? slugify(data.slug) : slugify(data.title);
    let finalSlug = baseSlug;
    let counter = 1;

    while (await prisma.strategy.findUnique({ where: { slug: finalSlug } })) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const created = await prisma.strategy.create({
      data: {
        title: data.title,
        slug: finalSlug,
        category: data.category,
        timeframe: data.timeframe,
        winRate: data.winRate,
        riskReward: data.riskReward,
        market: data.market,
        description: data.description,
        rules: data.rules,
        indicatorBadge: data.indicatorBadge,
        difficulty: data.difficulty,
        active: data.active,
        featured: data.featured,
      },
    });

    return NextResponse.json({ success: true, strategy: created }, { status: 201 });
  } catch (err: any) {
    console.error("Admin strategy creation error:", err);
    return NextResponse.json({ success: false, error: "Failed to create strategy" }, { status: 500 });
  }
}

