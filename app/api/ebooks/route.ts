import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { getDevEbooks } from "@/lib/dev-store";

export const dynamic = "force-dynamic";

/**
 * Public eBooks Catalog Endpoint
 *
 * GET /api/ebooks
 * GET /api/ebooks?slug=<slug>
 *
 * Returns only active/published eBook metadata.
 * SENSITIVE FIELDS EXCLUDED:
 * - PDF download links / storage file keys (fileKey, pdfUrl)
 * - Full book chapter contents (content)
 * - Internal sales records
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug")?.toLowerCase().trim();

    // Query published/active eBooks from database
    let dbEbooks: any[] = [];
    try {
      dbEbooks = await prisma.ebook.findMany({
        where: {
          active: true,
          ...(slug ? { slug } : {}),
        },
        include: {
          category: {
            select: { id: true, name: true, slug: true },
          },
          chapters: {
            select: {
              id: true,
              title: true,
              order: true,
              // EXCLUDED: content (full chapter text)
            },
            orderBy: { order: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    } catch (dbError) {
      console.warn("Prisma public ebooks query skipped:", dbError);
    }

    // Merge dev-store eBooks STRICTLY in non-production
    const devEbooks =
      process.env.NODE_ENV !== "production"
        ? getDevEbooks()
            .filter((eb: any) => eb.active !== false && (!slug || eb.slug === slug || eb.id === slug))
            .map((eb: any) => ({
              id: eb.id,
              title: eb.title,
              slug: eb.slug,
              shortDescription: eb.shortDescription || "",
              description: eb.description || eb.shortDescription || "",
              price: Number(eb.price),
              category: {
                id: slugify(eb.category || "Price Action"),
                name: eb.category || "Price Action",
                slug: slugify(eb.category || "Price Action"),
              },
              coverImage: eb.coverImage || null,
              // EXCLUDED: pdfUrl, fileKey
              pages: eb.pages || 120,
              featured: eb.featured || false,
              active: true,
              whatYouWillLearn: eb.whatYouWillLearn || [
                "Chart analysis and setup identification",
                "Risk management & stop-loss rules",
              ],
              chapters: (eb.chapters || []).map((ch: any, idx: number) => ({
                id: ch.id || `ch-${idx + 1}`,
                title: ch.title || `Chapter ${idx + 1}`,
                order: ch.order || idx + 1,
                // EXCLUDED: content
              })),
              createdAt: eb.createdAt || new Date().toISOString(),
            }))
        : [];

    const combined = dbEbooks.map((b: any) => ({
      id: b.id,
      title: b.title,
      slug: b.slug,
      shortDescription: b.shortDescription,
      description: b.description || b.shortDescription,
      price: Number(b.price),
      category: b.category ? { id: b.category.id, name: b.category.name, slug: b.category.slug } : null,
      coverImage: b.coverImage || null,
      // EXCLUDED: fileKey, pdfUrl
      pages: 120,
      featured: b.featured || false,
      active: true,
      whatYouWillLearn: b.whatYouWillLearn || [],
      chapters: b.chapters.map((ch: any) => ({
        id: ch.id,
        title: ch.title,
        order: ch.order,
      })),
      createdAt: b.createdAt,
    }));

    // Add dev-store eBooks not already in DB
    for (const devEb of devEbooks) {
      if (!combined.some((b: any) => b.id === devEb.id || b.slug === devEb.slug)) {
        combined.push(devEb);
      }
    }

    const filtered = slug
      ? combined.filter((b: any) => b.slug === slug || b.id === slug)
      : combined;

    return NextResponse.json({
      success: true,
      ebooks: filtered,
      ebook: slug ? filtered[0] || null : undefined,
    });
  } catch (error) {
    console.error("Public ebooks fetch error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load public ebooks catalog" },
      { status: 500 }
    );
  }
}
