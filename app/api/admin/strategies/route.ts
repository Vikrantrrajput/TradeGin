import { NextRequest, NextResponse } from "next/server";
import { MediaPurpose } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { resolveAndBindMediaAsset } from "@/lib/media-assets";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const createStrategySchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  slug: z.string().optional(),
  category: z.string().min(1, "Category is required").default("Trading Strategy"),
  timeframe: z.string().optional().nullable(),
  winRate: z.string().optional().nullable(),
  riskReward: z.string().optional().nullable(),
  market: z.string().optional().nullable(),
  description: z.string().min(10, "Description must be at least 10 characters"),
  rules: z.array(z.string()).optional().default([]),
  whatYouWillLearn: z.array(z.string()).optional().default([]),
  indicatorBadge: z.string().optional().nullable(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional().default("Intermediate"),
  price: z.coerce.number().min(0, "Price cannot be negative").optional().default(0),
  coverImage: z.string().optional().nullable(),
  coverAssetId: z.string().optional().nullable(),
  pdfUrl: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
  pdfAssetId: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
  pages: z.coerce.number().int().positive().optional().nullable(),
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
    return NextResponse.json({
      success: true,
      strategies: strategies.map((s) => ({
        ...s,
        price: Number(s.price ?? 0),
      })),
    });
  } catch (err: unknown) {
    console.error("Admin strategies fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to load strategies" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveErr = await verifyLiveDbAdmin(session.user.id);
  if (liveErr) return liveErr;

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
    const baseSlug = data.slug ? slugify(data.slug) : slugify(data.title);
    let finalSlug = baseSlug || `strategy-${Date.now()}`;
    let counter = 1;

    while (await prisma.strategy.findUnique({ where: { slug: finalSlug } })) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const pdfSource = data.pdfUrl || data.fileKey || null;
    let resolvedCoverUrl: string | null = null;
    let resolvedPdf: Awaited<ReturnType<typeof resolveAndBindMediaAsset>> = null;

    try {
      if (data.coverAssetId || data.coverImage) {
        const boundCover = await resolveAndBindMediaAsset({
          assetId: data.coverAssetId,
          existingKeyOrUrl: data.coverImage,
          expectedPurpose: MediaPurpose.STRATEGY_COVER,
          productType: "STRATEGY",
        });
        resolvedCoverUrl = boundCover ? boundCover.publicUrl || boundCover.objectKey : null;
      }

      if (data.pdfAssetId || pdfSource) {
        resolvedPdf = await resolveAndBindMediaAsset({
          assetId: data.pdfAssetId,
          existingKeyOrUrl: pdfSource,
          expectedPurpose: MediaPurpose.STRATEGY_PDF,
          productType: "STRATEGY",
        });
      }
    } catch (assetErr: unknown) {
      const msg = assetErr instanceof Error ? assetErr.message : "Invalid media asset reference";
      return NextResponse.json(
        { success: false, error: msg },
        { status: 400 }
      );
    }

    const created = await prisma.strategy.create({
      data: {
        title: data.title,
        slug: finalSlug,
        category: data.category,
        timeframe: data.timeframe || "15m / Daily",
        winRate: data.winRate || "Rule-Based",
        riskReward: data.riskReward || "1:2+",
        market: data.market || "Nifty & Bank Nifty",
        description: data.description,
        rules: data.rules,
        whatYouWillLearn: data.whatYouWillLearn,
        indicatorBadge: data.indicatorBadge,
        difficulty: data.difficulty,
        price: Number(data.price || 0),
        coverImage: resolvedCoverUrl,
        fileKey: resolvedPdf?.objectKey || null,
        fileName: resolvedPdf?.fileName ?? data.fileName ?? null,
        fileMimeType: resolvedPdf?.mimeType ?? null,
        fileSizeBytes: resolvedPdf?.sizeBytes ?? null,
        pages: data.pages ?? null,
        active: data.active,
        featured: data.featured,
      },
    });

    await Promise.all([
      data.coverAssetId || resolvedCoverUrl
        ? resolveAndBindMediaAsset({
            assetId: data.coverAssetId,
            existingKeyOrUrl: resolvedCoverUrl,
            expectedPurpose: MediaPurpose.STRATEGY_COVER,
            productType: "STRATEGY",
            productId: created.id,
          }).catch(() => {})
        : Promise.resolve(),
      data.pdfAssetId
        ? resolveAndBindMediaAsset({
            assetId: data.pdfAssetId,
            existingKeyOrUrl: pdfSource,
            expectedPurpose: MediaPurpose.STRATEGY_PDF,
            productType: "STRATEGY",
            productId: created.id,
          }).catch(() => {})
        : Promise.resolve(),
    ]);

    return NextResponse.json(
      { success: true, strategy: { ...created, price: Number(created.price ?? 0) } },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("Admin strategy creation error:", err);
    return NextResponse.json({ success: false, error: "Failed to create strategy" }, { status: 500 });
  }
}

