import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { getDevEbookById, getDevEbookBySlug } from "@/lib/dev-store";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Authentication required to access eBook content." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Missing eBook identifier" }, { status: 400 });
    }

    const userId = session.user.id;
    const userRole = session.user.role;

    // 1. Server-side entitlement check: must have completed purchase, free product status, or admin role
    const entitlement = await checkProductEntitlement({
      userId,
      productIdOrSlug: id,
      productType: "EBOOK",
      userRole,
    });

    if (!entitlement.hasAccess) {
      return NextResponse.json(
        { error: "Access denied. You have not purchased this eBook." },
        { status: 403 }
      );
    }

    const allowUnpublished =
      entitlement.reason === "VERIFIED_PURCHASE" || userRole === "ADMIN";

    // 2. Locate eBook and protected chapters in PostgreSQL
    let dbEbook: any = null;
    try {
      dbEbook = await prisma.ebook.findFirst({
        where: {
          OR: [{ id }, { slug: id }],
          ...(allowUnpublished ? {} : { active: true }),
        },
        include: {
          category: true,
          chapters: {
            orderBy: { order: "asc" },
          },
        },
      });
    } catch (err) {
      console.warn("DB query failed in protected ebook route:", err);
    }

    if (dbEbook) {
      return NextResponse.json(
        {
          success: true,
          ebook: {
            id: dbEbook.id,
            title: dbEbook.title,
            slug: dbEbook.slug,
            description: dbEbook.description,
            category: dbEbook.category
              ? { id: dbEbook.category.id, name: dbEbook.category.name, slug: dbEbook.category.slug }
              : null,
            coverImage: dbEbook.coverImage,
            // Raw storage keys and permanent URLs are NEVER returned here; PDFs load via short-lived /pdf endpoint.
            pdfUrl: null,
            hasPdf: Boolean(dbEbook.fileKey),
            fileName: dbEbook.fileName || null,
            pages: dbEbook.pages || null,
            chapters: dbEbook.chapters.map((ch: any) => ({
              id: ch.id,
              title: ch.title,
              order: ch.order,
              content: ch.content || "",
            })),
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // 3. In non-production, check local dev-store
    if (process.env.NODE_ENV !== "production") {
      const devEb = getDevEbookById(id) || getDevEbookBySlug(id);
      if (devEb) {
        return NextResponse.json({
          success: true,
          ebook: {
            id: devEb.id,
            title: devEb.title,
            slug: devEb.slug,
            description: devEb.description || "",
            category: { name: devEb.category || "Price Action", slug: "price-action" },
            coverImage: devEb.coverImage || null,
            pdfUrl: null,
            chapters: (devEb.chapters || []).map((ch: any, idx: number) => ({
              id: ch.id || `ch-${idx + 1}`,
              title: ch.title || `Chapter ${idx + 1}`,
              order: ch.order || idx + 1,
              content: ch.content || "",
            })),
          },
        });
      }
    }

    return NextResponse.json(
      { error: "eBook not found" },
      { status: 404 }
    );
  } catch (error: any) {
    console.error("Error retrieving protected eBook:", error);
    return NextResponse.json(
      { error: "Internal server error retrieving protected eBook" },
      { status: 500 }
    );
  }
}
