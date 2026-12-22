import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { EbookDetailClient, PublicEbookDetail } from "@/components/products/EbookDetailClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getActiveEbook(slugOrId: string): Promise<PublicEbookDetail | null> {
  try {
    const dbEbook = await prisma.ebook.findFirst({
      where: {
        active: true,
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
      include: {
        category: { select: { name: true, slug: true } },
        chapters: {
          select: { order: true, title: true },
          orderBy: { order: "asc" },
        },
      },
    });

    if (dbEbook) {
      return {
        id: dbEbook.id,
        title: dbEbook.title,
        slug: dbEbook.slug,
        shortDescription: dbEbook.shortDescription,
        description: dbEbook.description || dbEbook.shortDescription,
        price: Number(dbEbook.price),
        coverImage: dbEbook.coverImage || null,
        category: dbEbook.category
          ? { name: dbEbook.category.name, slug: dbEbook.category.slug }
          : { name: "Trading Guide", slug: "trading-guide" },
        featured: dbEbook.featured,
        whatYouWillLearn: dbEbook.whatYouWillLearn || [],
        chapters: dbEbook.chapters.map((ch) => ({
          order: ch.order,
          title: ch.title,
        })),
      };
    }
  } catch (err) {
    console.warn("Prisma ebook detail lookup error:", err);
  }

  if (process.env.NODE_ENV !== "production") {
    const { getDevEbookBySlug, getDevEbookById } = await import("@/lib/dev-store");
    const devEb = getDevEbookBySlug(slugOrId) || getDevEbookById(slugOrId);
    if (devEb && devEb.active !== false) {
      return {
        id: devEb.id,
        title: devEb.title,
        slug: devEb.slug,
        shortDescription: devEb.shortDescription || "",
        description: devEb.description || devEb.shortDescription || "",
        price: Number(devEb.price),
        coverImage: devEb.coverImage || null,
        category: { name: devEb.category || "Price Action", slug: "price-action" },
        featured: Boolean(devEb.featured),
        whatYouWillLearn: devEb.whatYouWillLearn || [],
        chapters: (devEb.chapters || []).map((ch: { order?: number; title?: string }, idx: number) => ({
          order: ch.order || idx + 1,
          title: ch.title || `Chapter ${idx + 1}`,
        })),
      };
    }
  }

  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const ebook = await getActiveEbook(slug);

  if (!ebook) {
    return { title: "eBook Not Found" };
  }

  return {
    title: ebook.title,
    description: ebook.shortDescription || ebook.description.slice(0, 160),
  };
}

export default async function EbookDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const ebook = await getActiveEbook(slug);

  if (!ebook) {
    notFound();
  }

  return <EbookDetailClient ebook={ebook} />;
}
