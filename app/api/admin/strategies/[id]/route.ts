import { NextRequest, NextResponse } from "next/server";
import { MediaPurpose } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { resolveAndBindMediaAsset, retireUnusedMediaKeys } from "@/lib/media-assets";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const updateStrategySchema = z.object({
  title: z.string().min(3).max(200).optional(),
  slug: z.string().optional(),
  category: z.string().optional(),
  timeframe: z.string().optional().nullable(),
  winRate: z.string().optional().nullable(),
  riskReward: z.string().optional().nullable(),
  market: z.string().optional().nullable(),
  description: z.string().min(10).optional(),
  rules: z.array(z.string()).optional(),
  whatYouWillLearn: z.array(z.string()).optional(),
  indicatorBadge: z.string().optional().nullable(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional(),
  price: z.coerce.number().min(0).optional(),
  coverImage: z.string().optional().nullable(),
  coverAssetId: z.string().optional().nullable(),
  pdfUrl: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
  pdfAssetId: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
  pages: z.coerce.number().int().positive().optional().nullable(),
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

    return NextResponse.json({
      success: true,
      strategy: { ...strategy, price: Number(strategy.price ?? 0) },
    });
  } catch (err: unknown) {
    console.error("Strategy fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to fetch strategy" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveErr = await verifyLiveDbAdmin(session.user.id);
  if (liveErr) return liveErr;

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

    const existingStrategy = await prisma.strategy.findUnique({
      where: { id },
      select: { id: true, coverImage: true, fileKey: true },
    });
    if (!existingStrategy) {
      return NextResponse.json({ success: false, error: "Strategy not found" }, { status: 404 });
    }

    const data = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.timeframe !== undefined) updateData.timeframe = data.timeframe;
    if (data.winRate !== undefined) updateData.winRate = data.winRate;
    if (data.riskReward !== undefined) updateData.riskReward = data.riskReward;
    if (data.market !== undefined) updateData.market = data.market;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.rules !== undefined) updateData.rules = data.rules;
    if (data.whatYouWillLearn !== undefined) updateData.whatYouWillLearn = data.whatYouWillLearn;
    if (data.indicatorBadge !== undefined) updateData.indicatorBadge = data.indicatorBadge;
    if (data.difficulty !== undefined) updateData.difficulty = data.difficulty;
    if (data.price !== undefined) updateData.price = Number(data.price);
    if (data.pages !== undefined) updateData.pages = data.pages ?? null;
    if (data.active !== undefined) updateData.active = data.active;
    if (data.featured !== undefined) updateData.featured = data.featured;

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

    const hasPdfUpdate =
      data.pdfUrl !== undefined || data.fileKey !== undefined || Boolean(data.pdfAssetId);
    const pdfSource = hasPdfUpdate ? data.pdfUrl || data.fileKey || null : undefined;

    let resolvedCoverUrl: string | null | undefined = undefined;
    let resolvedPdf: Awaited<ReturnType<typeof resolveAndBindMediaAsset>> | undefined = undefined;

    try {
      if (data.coverAssetId || data.coverImage !== undefined) {
        const boundCover = await resolveAndBindMediaAsset({
          assetId: data.coverAssetId,
          existingKeyOrUrl: data.coverImage,
          expectedPurpose: MediaPurpose.STRATEGY_COVER,
          productType: "STRATEGY",
          productId: id,
        });
        resolvedCoverUrl = boundCover ? boundCover.publicUrl || boundCover.objectKey : null;
        updateData.coverImage = resolvedCoverUrl;
      }

      if (data.pdfAssetId || pdfSource !== undefined) {
        resolvedPdf = await resolveAndBindMediaAsset({
          assetId: data.pdfAssetId,
          existingKeyOrUrl: pdfSource,
          expectedPurpose: MediaPurpose.STRATEGY_PDF,
          productType: "STRATEGY",
          productId: id,
        });
        updateData.fileKey = resolvedPdf?.objectKey || null;
        updateData.fileName = resolvedPdf?.fileName ?? data.fileName ?? null;
        updateData.fileMimeType = resolvedPdf?.mimeType ?? null;
        updateData.fileSizeBytes = resolvedPdf?.sizeBytes ?? null;
      }
    } catch (assetErr: unknown) {
      const msg = assetErr instanceof Error ? assetErr.message : "Invalid media asset reference";
      return NextResponse.json(
        { success: false, error: msg },
        { status: 400 }
      );
    }

    const updated = await prisma.strategy.update({
      where: { id },
      data: updateData,
    });

    const retired: Array<string | null> = [];
    if (resolvedPdf !== undefined && existingStrategy.fileKey && existingStrategy.fileKey !== updated.fileKey) {
      retired.push(existingStrategy.fileKey);
    }
    if (resolvedCoverUrl !== undefined && existingStrategy.coverImage && existingStrategy.coverImage !== updated.coverImage) {
      retired.push(existingStrategy.coverImage);
    }
    if (retired.length > 0) {
      await retireUnusedMediaKeys(retired);
    }

    return NextResponse.json({
      success: true,
      strategy: { ...updated, price: Number(updated.price ?? 0) },
    });
  } catch (err: unknown) {
    console.error("Strategy update error:", err);
    return NextResponse.json({ success: false, error: "Failed to update strategy" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveErr = await verifyLiveDbAdmin(session.user.id);
  if (liveErr) return liveErr;

  try {
    const { id } = await params;
    const purchasesCount = await prisma.purchase.count({
      where: { productId: id, productType: "STRATEGY" },
    });

    if (purchasesCount > 0) {
      await prisma.strategy.update({
        where: { id },
        data: { active: false },
      });
      return NextResponse.json({
        success: true,
        message: "Strategy has existing purchases, so it was unpublished instead of deleted.",
        unreleased: true,
      });
    }

    const existingStrategy = await prisma.strategy.findUnique({
      where: { id },
      select: { fileKey: true, coverImage: true },
    });

    await prisma.strategy.delete({
      where: { id },
    });

    if (existingStrategy) {
      await retireUnusedMediaKeys([existingStrategy.fileKey, existingStrategy.coverImage]);
    }

    return NextResponse.json({ success: true, message: "Strategy deleted successfully" });
  } catch (err: unknown) {
    console.error("Strategy deletion error:", err);
    return NextResponse.json({ success: false, error: "Failed to delete strategy" }, { status: 500 });
  }
}

