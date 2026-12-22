import { NextRequest, NextResponse } from "next/server";
import { MediaPurpose } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { resolveAndBindMediaAsset, retireUnusedMediaKeys } from "@/lib/media-assets";
import { slugify } from "@/lib/utils";
import { getDevEbooks, createDevEbook, updateDevEbook, deleteDevEbook } from "@/lib/dev-store";
import { z } from "zod";

const createEbookSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  shortDescription: z.string().min(10, "Short description must be at least 10 characters").max(500),
  description: z.string().optional().default(""),
  price: z.number().positive("Price must be a positive number"),
  category: z.string().optional().default("Price Action"),
  coverImage: z.string().optional().nullable(),
  coverAssetId: z.string().optional().nullable(),
  pdfUrl: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
  pdfAssetId: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
  pages: z.number().int().positive().optional().default(100),
  previewPdfUrl: z.string().optional().nullable(),
  featured: z.boolean().optional().default(false),
  whatYouWillLearn: z.array(z.string()).optional().default([]),
  chapters: z.array(z.object({
    title: z.string(),
    content: z.string(),
    order: z.number().int(),
  })).optional().default([]),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const dbEbooks = await prisma.ebook.findMany({
      include: { category: true, chapters: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, ebooks: dbEbooks });
  } catch (error) {
    if (process.env.NODE_ENV === "production") {
      console.error("Prisma ebooks query failed:", error);
      return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
    }
    console.warn("Prisma ebooks query skipped, loading from dev store:", error);
    const devEbooks = getDevEbooks().map((devEb) => ({
      id: devEb.id,
      title: devEb.title,
      slug: devEb.slug,
      shortDescription: devEb.shortDescription || "",
      description: devEb.description || "",
      price: devEb.price,
      category: { name: devEb.category || "Price Action", slug: slugify(devEb.category || "Price Action") },
      coverImage: devEb.coverImage || null,
      fileKey: devEb.pdfUrl || null,
      pages: devEb.pages || 120,
      featured: devEb.featured || false,
      active: devEb.active ?? true,
      salesCount: 0,
    }));
    return NextResponse.json({ success: true, ebooks: devEbooks });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveErr = await verifyLiveDbAdmin(session.user.id);
    if (liveErr) return liveErr;

    const body = await req.json();
    const parsed = createEbookSchema.safeParse(body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const {
      title,
      shortDescription,
      description,
      price,
      category,
      coverImage,
      coverAssetId,
      pdfUrl,
      fileKey,
      pdfAssetId,
      fileName,
      pages,
      featured,
      whatYouWillLearn,
      chapters,
    } = parsed.data;

    let slug = slugify(title);
    const pdfSource = pdfUrl || fileKey || null;

    // Save in dev store ONLY in non-production
    const devEbook =
      process.env.NODE_ENV !== "production"
        ? createDevEbook({
            title,
            slug,
            shortDescription,
            description,
            price,
            category: category || "Price Action",
            coverImage: coverImage || null,
            pdfUrl: pdfSource,
            pages: pages || 120,
            featured: featured ?? false,
            active: true,
            whatYouWillLearn:
              whatYouWillLearn && whatYouWillLearn.length > 0
                ? whatYouWillLearn
                : ["Chart analysis and setup identification", "Risk management & stop-loss rules"],
            chapters: chapters || [],
          })
        : null;

    try {
      let attempts = 0;
      while (attempts < 5) {
        const existing = await prisma.ebook.findUnique({ where: { slug } });
        if (!existing) break;
        slug = `${slugify(title)}-${Math.floor(Math.random() * 1000)}`;
        attempts++;
      }

      // Find or create category if specified
      let categoryId: string | null = null;
      if (category) {
        try {
          const catSlug = slugify(category);
          const existingCat = await prisma.category.findUnique({ where: { slug: catSlug } });
          if (existingCat) {
            categoryId = existingCat.id;
          } else {
            const newCat = await prisma.category.create({
              data: { name: category, slug: catSlug, type: "EBOOK" },
            });
            categoryId = newCat.id;
          }
        } catch {
          // category link optional
        }
      }

      let resolvedCoverUrl: string | null = coverImage || null;
      let resolvedPdf: Awaited<ReturnType<typeof resolveAndBindMediaAsset>> = null;

      try {
        const resolvedCover = await resolveAndBindMediaAsset({
          assetId: coverAssetId,
          existingKeyOrUrl: coverImage,
          expectedPurpose: MediaPurpose.EBOOK_COVER,
          productType: "EBOOK",
        });
        if (resolvedCover) resolvedCoverUrl = resolvedCover.publicUrl || resolvedCover.objectKey;

        resolvedPdf = await resolveAndBindMediaAsset({
          assetId: pdfAssetId,
          existingKeyOrUrl: pdfSource,
          expectedPurpose: MediaPurpose.EBOOK_PDF,
          productType: "EBOOK",
        });
      } catch (assetErr: any) {
        return NextResponse.json(
          { error: assetErr?.message || "Invalid media asset reference" },
          { status: 400 }
        );
      }

      const newEbook = await prisma.ebook.create({
        data: {
          title,
          slug,
          shortDescription,
          description: description.trim() || shortDescription,
          price,
          coverImage: resolvedCoverUrl,
          fileKey: resolvedPdf?.objectKey || null,
          fileName: resolvedPdf?.fileName || fileName || null,
          fileMimeType: resolvedPdf?.mimeType || null,
          fileSizeBytes: resolvedPdf?.sizeBytes || null,
          pages: pages || null,
          featured: featured ?? false,
          active: true,
          categoryId,
          whatYouWillLearn: whatYouWillLearn && whatYouWillLearn.length > 0
            ? whatYouWillLearn
            : ["Chart analysis and setup identification", "Risk management & stop-loss rules"],
          chapters: chapters && chapters.length > 0 ? {
            create: chapters.map((ch, idx) => ({
              title: ch.title,
              content: ch.content || "",
              order: ch.order || idx + 1,
            })),
          } : undefined,
        },
      });

      if (coverAssetId) {
        await prisma.mediaAsset.updateMany({
          where: { id: coverAssetId },
          data: { ebookId: newEbook.id },
        });
      }
      if (pdfAssetId) {
        await prisma.mediaAsset.updateMany({
          where: { id: pdfAssetId },
          data: { ebookId: newEbook.id },
        });
      }

      return NextResponse.json({
        success: true,
        ebook: {
          id: newEbook.id,
          title: newEbook.title,
          slug: newEbook.slug,
          price: Number(newEbook.price),
          category: category || "Price Action",
          coverImage: newEbook.coverImage,
          fileKey: newEbook.fileKey,
          fileName: newEbook.fileName,
          fileSizeBytes: newEbook.fileSizeBytes,
          pdfUrl: newEbook.fileKey,
          pages: newEbook.pages || pages || 120,
          salesCount: 0,
          active: newEbook.active,
          featured: newEbook.featured,
        },
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production" || !devEbook) {
        console.error("Prisma DB create eBook failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to create eBook" }, { status: 503 });
      }
      console.warn("Prisma DB create failed, returning dev store eBook response:", dbError);
      return NextResponse.json({
        success: true,
        ebook: {
          id: devEbook.id,
          title: devEbook.title,
          slug: devEbook.slug,
          price: devEbook.price,
          category: devEbook.category || "Price Action",
          pdfUrl: devEbook.pdfUrl,
          pages: devEbook.pages || 120,
          salesCount: 0,
          active: true,
          featured: devEbook.featured ?? false,
        },
      });
    }
  } catch (error) {
    console.error("Error creating ebook:", error);
    return NextResponse.json({ error: "Failed to create eBook. Please check inputs and try again." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveErr = await verifyLiveDbAdmin(session.user.id);
    if (liveErr) return liveErr;

    const body = await req.json();
    const {
      id,
      title,
      shortDescription,
      description,
      price,
      category,
      coverImage,
      coverAssetId,
      pdfUrl,
      fileKey,
      pdfAssetId,
      fileName,
      pages,
      featured,
      active,
      whatYouWillLearn,
      chapters,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "eBook ID is required" }, { status: 400 });
    }

    const hasPdfSourceUpdate = pdfUrl !== undefined || fileKey !== undefined || Boolean(pdfAssetId);
    const pdfSource = hasPdfSourceUpdate ? (pdfUrl || fileKey || null) : undefined;

    // Update dev-store ONLY in non-production
    if (process.env.NODE_ENV !== "production") {
      updateDevEbook(id, {
        ...(title ? { title } : {}),
        ...(shortDescription ? { shortDescription } : {}),
        ...(description ? { description } : {}),
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(category ? { category } : {}),
        ...(coverImage !== undefined ? { coverImage } : {}),
        ...(pdfSource !== undefined ? { pdfUrl: pdfSource } : {}),
        ...(pages !== undefined ? { pages: Number(pages) } : {}),
        ...(featured !== undefined ? { featured } : {}),
        ...(active !== undefined ? { active } : {}),
        ...(whatYouWillLearn ? { whatYouWillLearn } : {}),
        ...(chapters ? { chapters } : {}),
      });
    }

    try {
      let categoryId: string | undefined = undefined;
      if (category) {
        const catSlug = slugify(category);
        const existingCat = await prisma.category.findUnique({ where: { slug: catSlug } });
        if (existingCat) {
          categoryId = existingCat.id;
        } else {
          const newCat = await prisma.category.create({
            data: { name: category, slug: catSlug, type: "EBOOK" },
          });
          categoryId = newCat.id;
        }
      }

      const existingEbook = await prisma.ebook.findUnique({
        where: { id },
        select: { id: true, coverImage: true, fileKey: true },
      });

      let resolvedCoverUrl: string | null | undefined = coverImage;
      let resolvedPdf: Awaited<ReturnType<typeof resolveAndBindMediaAsset>> | undefined = undefined;

      try {
        if (coverAssetId || coverImage !== undefined) {
          const boundCover = await resolveAndBindMediaAsset({
            assetId: coverAssetId,
            existingKeyOrUrl: coverImage,
            expectedPurpose: MediaPurpose.EBOOK_COVER,
            productType: "EBOOK",
            productId: id,
          });
          resolvedCoverUrl = boundCover ? (boundCover.publicUrl || boundCover.objectKey) : null;
        }

        if (pdfAssetId || pdfSource !== undefined) {
          resolvedPdf = await resolveAndBindMediaAsset({
            assetId: pdfAssetId,
            existingKeyOrUrl: pdfSource,
            expectedPurpose: MediaPurpose.EBOOK_PDF,
            productType: "EBOOK",
            productId: id,
          });
        }
      } catch (assetErr: any) {
        return NextResponse.json(
          { error: assetErr?.message || "Invalid media asset reference" },
          { status: 400 }
        );
      }

      const updated = await prisma.ebook.update({
        where: { id },
        data: {
          ...(title ? { title } : {}),
          ...(shortDescription ? { shortDescription } : {}),
          ...(description ? { description } : {}),
          ...(price !== undefined ? { price: Number(price) } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(resolvedCoverUrl !== undefined ? { coverImage: resolvedCoverUrl } : {}),
          ...(resolvedPdf !== undefined
            ? {
                fileKey: resolvedPdf?.objectKey || null,
                fileName: resolvedPdf?.fileName ?? fileName ?? null,
                fileMimeType: resolvedPdf?.mimeType ?? null,
                fileSizeBytes: resolvedPdf?.sizeBytes ?? null,
              }
            : {}),
          ...(pages !== undefined ? { pages: Number(pages) || null } : {}),
          ...(featured !== undefined ? { featured } : {}),
          ...(active !== undefined ? { active } : {}),
          ...(whatYouWillLearn ? { whatYouWillLearn } : {}),
          ...(chapters && Array.isArray(chapters)
            ? {
                chapters: {
                  deleteMany: {},
                  create: chapters.map((ch: any, idx: number) => ({
                    title: ch.title,
                    content: ch.content || "",
                    order: ch.order || idx + 1,
                  })),
                },
              }
            : {}),
        },
      });

      if (existingEbook) {
        const retired: Array<string | null> = [];
        if (resolvedPdf !== undefined && existingEbook.fileKey && existingEbook.fileKey !== updated.fileKey) {
          retired.push(existingEbook.fileKey);
        }
        if (resolvedCoverUrl !== undefined && existingEbook.coverImage && existingEbook.coverImage !== updated.coverImage) {
          retired.push(existingEbook.coverImage);
        }
        if (retired.length > 0) {
          await retireUnusedMediaKeys(retired);
        }
      }

      return NextResponse.json({ success: true, ebook: updated });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB update ebook failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to update eBook" }, { status: 503 });
      }
      console.warn("Prisma DB update ebook fallback:", dbError);
      return NextResponse.json({ success: true, message: "eBook updated successfully" });
    }
  } catch (error) {
    console.error("Error updating ebook:", error);
    return NextResponse.json({ error: "Failed to update eBook" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing eBook ID" }, { status: 400 });
    }

    if (process.env.NODE_ENV !== "production") {
      deleteDevEbook(id);
    }

    try {
      const purchasesCount = await prisma.purchase.count({
        where: { productId: id, productType: "EBOOK" },
      });

      if (purchasesCount > 0) {
        await prisma.ebook.update({
          where: { id },
          data: { active: false },
        });
        return NextResponse.json({
          success: true,
          message: "eBook has existing purchases, so it was unpublished instead of deleted.",
          unreleased: true,
        });
      }

      const existingEbook = await prisma.ebook.findUnique({
        where: { id },
        select: { fileKey: true, coverImage: true },
      });

      await prisma.ebook.delete({ where: { id } });
      if (existingEbook) {
        await retireUnusedMediaKeys([existingEbook.fileKey, existingEbook.coverImage]);
      }
      return NextResponse.json({ success: true, message: "eBook deleted successfully" });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB delete ebook failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to delete eBook" }, { status: 503 });
      }
      console.warn("Prisma DB delete ebook fallback:", dbError);
      return NextResponse.json({ success: true, message: "eBook deleted successfully" });
    }
  } catch (error) {
    console.error("Error deleting ebook:", error);
    return NextResponse.json({ error: "Failed to delete eBook" }, { status: 500 });
  }
}
