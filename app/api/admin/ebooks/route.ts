import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { getDevEbooks, createDevEbook } from "@/lib/dev-store";
import { z } from "zod";

const createEbookSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  shortDescription: z.string().min(10, "Short description must be at least 10 characters").max(500),
  description: z.string().min(20, "Detailed description must be at least 20 characters"),
  price: z.number().positive("Price must be a positive number"),
  category: z.string().optional().default("Price Action"),
  coverImage: z.string().optional().nullable(),
  pdfUrl: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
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
    const devEbooks = getDevEbooks();
    // Merge dev ebooks that aren't in DB
    const combined = [...dbEbooks];
    for (const devEb of devEbooks) {
      if (!combined.some((b: any) => b.id === devEb.id || b.slug === devEb.slug)) {
        combined.push({
          id: devEb.id,
          title: devEb.title,
          slug: devEb.slug,
          shortDescription: devEb.shortDescription || "",
          description: devEb.description || "",
          price: devEb.price as any,
          category: { name: devEb.category || "Price Action", slug: slugify(devEb.category || "Price Action") } as any,
          coverImage: devEb.coverImage || null,
          fileKey: devEb.pdfUrl || null,
          pages: devEb.pages || 120,
          featured: devEb.featured || false,
          active: devEb.active ?? true,
          salesCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          categoryId: null,
          previewPdfUrl: null,
          whatYouWillLearn: devEb.whatYouWillLearn || [],
          chapters: devEb.chapters || [],
        } as any);
      }
    }
    return NextResponse.json({ success: true, ebooks: combined });
  } catch (error) {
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
    const { error } = await requireAdmin();
    if (error) return error;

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
      pdfUrl,
      fileKey,
      pages,
      featured,
      whatYouWillLearn,
      chapters,
    } = parsed.data;

    let slug = slugify(title);
    const pdfSource = pdfUrl || fileKey || null;

    // Save in dev store to ensure it's always available
    const devEbook = createDevEbook({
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
      whatYouWillLearn: whatYouWillLearn && whatYouWillLearn.length > 0
        ? whatYouWillLearn
        : ["Chart analysis and setup identification", "Risk management & stop-loss rules"],
      chapters: chapters || [],
    });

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

      const newEbook = await prisma.ebook.create({
        data: {
          title,
          slug,
          shortDescription,
          description,
          price,
          coverImage: coverImage || null,
          fileKey: pdfSource,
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

      return NextResponse.json({
        success: true,
        ebook: {
          id: newEbook.id,
          title: newEbook.title,
          slug: newEbook.slug,
          price: Number(newEbook.price),
          category: category || "Price Action",
          pdfUrl: newEbook.fileKey,
          pages: pages || 120,
          salesCount: 0,
          active: newEbook.active,
          featured: newEbook.featured,
        },
      });
    } catch (dbError) {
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
