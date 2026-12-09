import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const updateStrategySchema = z.object({
  title: z.string().min(3).max(200).optional(),
  slug: z.string().optional(),
  category: z.string().optional(),
  timeframe: z.string().optional(),
  winRate: z.string().optional(),
  riskReward: z.string().optional(),
  market: z.string().optional(),
  description: z.string().min(10).optional(),
  rules: z.array(z.string()).optional(),
  indicatorBadge: z.string().optional().nullable(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional(),
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await params;
    const strategy = await prisma.strategy.findUnique({
      where: { id },
    });

    if (!strategy) {
      return NextResponse.json({ success: false, error: "Strategy not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, strategy });
  } catch (err: any) {
    console.error("Strategy fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to fetch strategy" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateStrategySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updateData: any = { ...data };

    if (data.slug) {
      const baseSlug = slugify(data.slug);
      let finalSlug = baseSlug;
      let counter = 1;
      while (
        await prisma.strategy.findFirst({
          where: { slug: finalSlug, id: { not: id } },
        })
      ) {
        finalSlug = `${baseSlug}-${counter}`;
        counter++;
      }
      updateData.slug = finalSlug;
    }

    const updated = await prisma.strategy.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, strategy: updated });
  } catch (err: any) {
    console.error("Strategy update error:", err);
    return NextResponse.json({ success: false, error: "Failed to update strategy" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await params;
    await prisma.strategy.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Strategy deleted successfully" });
  } catch (err: any) {
    console.error("Strategy deletion error:", err);
    return NextResponse.json({ success: false, error: "Failed to delete strategy" }, { status: 500 });
  }
}

