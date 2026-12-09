import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { z } from "zod";

const updateArticleSchema = z.object({
  title: z.string().min(3).max(250).optional(),
  slug: z.string().optional(),
  category: z.string().optional(),
  content: z.string().min(10).optional(),
  excerpt: z.string().optional().nullable(),
  author: z.string().optional(),
  readTime: z.string().optional(),
  coverImage: z.string().optional().nullable(),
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
    const article = await prisma.article.findUnique({
      where: { id },
    });

    if (!article) {
      return NextResponse.json({ success: false, error: "Article not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, article });
  } catch (err: any) {
    console.error("Article fetch error:", err);
    return NextResponse.json({ success: false, error: "Failed to fetch article" }, { status: 500 });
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
    const parsed = updateArticleSchema.safeParse(body);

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
        await prisma.article.findFirst({
          where: { slug: finalSlug, id: { not: id } },
        })
      ) {
        finalSlug = `${baseSlug}-${counter}`;
        counter++;
      }
      updateData.slug = finalSlug;
    }

    if (data.content && !data.readTime) {
      const words = data.content.trim().split(/\s+/).length;
      const minutes = Math.max(1, Math.round(words / 200));
      updateData.readTime = `${minutes} min read`;
    }

    const updated = await prisma.article.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, article: updated });
  } catch (err: any) {
    console.error("Article update error:", err);
    return NextResponse.json({ success: false, error: "Failed to update article" }, { status: 500 });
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
    await prisma.article.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Article deleted successfully" });
  } catch (err: any) {
    console.error("Article deletion error:", err);
    return NextResponse.json({ success: false, error: "Failed to delete article" }, { status: 500 });
  }
}

