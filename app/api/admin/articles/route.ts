import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const createArticleSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(250),
  slug: z.string().optional(),
  category: z.string().min(1, "Category is required"),
  content: z.string().min(10, "Article content must be at least 10 characters"),
  excerpt: z.string().optional().nullable(),
  author: z.string().min(2, "Author name is required (minimum 2 characters)"),
  readTime: z.string().optional().nullable(),
  coverImage: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
  featured: z.boolean().optional().default(false),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const articles = await prisma.article.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, articles });
  } catch (err: any) {
    console.error("Admin articles fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to load articles" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createArticleSchema.safeParse(body);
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

    while (await prisma.article.findUnique({ where: { slug: finalSlug } })) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    // Auto-calculate read time based on standard reading speed (200 wpm)
    let calculatedReadTime = data.readTime;
    if (!calculatedReadTime) {
      const words = data.content.trim().split(/\s+/).length;
      const minutes = Math.max(1, Math.round(words / 200));
      calculatedReadTime = `${minutes} min read`;
    }

    const created = await prisma.article.create({
      data: {
        title: data.title,
        slug: finalSlug,
        category: data.category,
        content: data.content,
        excerpt: data.excerpt || data.content.slice(0, 160) + "...",
        author: data.author,
        readTime: calculatedReadTime,
        coverImage: data.coverImage,
        active: data.active,
        featured: data.featured,
      },
    });

    return NextResponse.json({ success: true, article: created }, { status: 201 });
  } catch (err: any) {
    console.error("Admin article creation error:", err);
    return NextResponse.json({ success: false, error: "Failed to create article" }, { status: 500 });
  }
}

