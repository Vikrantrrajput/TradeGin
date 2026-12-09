import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import {
  getDevCategories,
  createDevCategory,
  updateDevCategory,
  deleteDevCategory,
  getDevEbooks,
  getDevCourses,
} from "@/lib/dev-store";
import { z } from "zod";

const createCategorySchema = z.object({
  name: z.string().min(2, "Category name must be at least 2 characters").max(100),
  description: z.string().optional().nullable(),
  type: z.enum(["EBOOK", "COURSE"]).optional().nullable(),
  active: z.boolean().optional().default(true),
  referralAmount: z.number().min(0).optional().nullable(),
});

const updateCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional().nullable(),
  type: z.enum(["EBOOK", "COURSE"]).optional().nullable(),
  active: z.boolean().optional(),
  referralAmount: z.number().min(0).optional().nullable(),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const dbCategories = await prisma.category.findMany({
      include: {
        _count: {
          select: { ebooks: true, courses: true },
        },
      },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    });

    const formatted = dbCategories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      type: c.type,
      active: c.active,
      referralAmount: c.referralAmount ? Number(c.referralAmount) : null,
      ebooksCount: c._count.ebooks,
      coursesCount: c._count.courses,
      createdAt: c.createdAt.toISOString(),
    }));

    return NextResponse.json({ success: true, categories: formatted });
  } catch (dbError) {
    if (process.env.NODE_ENV === "production") {
      console.error("Prisma category fetch failed:", dbError);
      return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
    }
    console.warn("Prisma category fetch failed, falling back to dev store:", dbError);
    const devCats = getDevCategories();
    const devEbooks = getDevEbooks();
    const devCourses = getDevCourses();

    const formatted = devCats.map((devCat) => ({
      id: devCat.id,
      name: devCat.name,
      slug: devCat.slug,
      description: devCat.description || null,
      type: devCat.type || null,
      active: devCat.active,
      referralAmount: devCat.referralAmount || null,
      ebooksCount: devEbooks.filter((e) => e.category === devCat.name).length,
      coursesCount: devCourses.filter((c) => c.category === devCat.name).length,
      createdAt: devCat.createdAt,
    }));

    return NextResponse.json({ success: true, categories: formatted });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category data" },
        { status: 400 }
      );
    }

    const { name, description, type, active, referralAmount } = parsed.data;
    let slug = slugify(name);

    // Save in dev-store ONLY in non-production
    const devCat =
      process.env.NODE_ENV !== "production"
        ? createDevCategory({
            name,
            slug,
            description: description || null,
            type: type || null,
            active: active ?? true,
            referralAmount: referralAmount ?? null,
          })
        : null;

    try {
      let attempts = 0;
      while (attempts < 5) {
        const existing = await prisma.category.findUnique({ where: { slug } });
        if (!existing) break;
        slug = `${slugify(name)}-${Math.floor(Math.random() * 1000)}`;
        attempts++;
      }

      const newCat = await prisma.category.create({
        data: {
          name,
          slug,
          description: description || null,
          type: type || null,
          active: active ?? true,
          referralAmount: referralAmount !== null && referralAmount !== undefined ? referralAmount : null,
        },
      });

      return NextResponse.json({
        success: true,
        category: {
          id: newCat.id,
          name: newCat.name,
          slug: newCat.slug,
          description: newCat.description,
          type: newCat.type,
          active: newCat.active,
          referralAmount: newCat.referralAmount ? Number(newCat.referralAmount) : null,
          ebooksCount: 0,
          coursesCount: 0,
        },
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production" || !devCat) {
        console.error("Prisma DB create category failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to create category" }, { status: 503 });
      }
      console.warn("Prisma DB create category failed, returning dev-store category:", dbError);
      return NextResponse.json({
        success: true,
        category: {
          id: devCat.id,
          name: devCat.name,
          slug: devCat.slug,
          description: devCat.description,
          type: devCat.type,
          active: devCat.active,
          referralAmount: devCat.referralAmount,
          ebooksCount: 0,
          coursesCount: 0,
        },
      });
    }
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = updateCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const { id, name, description, type, active, referralAmount } = parsed.data;

    // Update in dev-store ONLY in non-production
    if (process.env.NODE_ENV !== "production") {
      updateDevCategory(id, {
        ...(name ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(active !== undefined ? { active } : {}),
        ...(referralAmount !== undefined ? { referralAmount } : {}),
      });
    }

    try {
      const updated = await prisma.category.update({
        where: { id },
        data: {
          ...(name ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(active !== undefined ? { active } : {}),
          ...(referralAmount !== undefined ? { referralAmount } : {}),
        },
      });

      return NextResponse.json({
        success: true,
        category: {
          id: updated.id,
          name: updated.name,
          slug: updated.slug,
          description: updated.description,
          type: updated.type,
          active: updated.active,
          referralAmount: updated.referralAmount ? Number(updated.referralAmount) : null,
        },
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB update category failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to update category" }, { status: 503 });
      }
      console.warn("Prisma DB update category failed, returning dev-store updated:", dbError);
      return NextResponse.json({
        success: true,
        message: "Category updated successfully",
      });
    }
  } catch (error) {
    console.error("Error updating category:", error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing category ID" }, { status: 400 });
    }

    // Delete in dev-store ONLY in non-production
    if (process.env.NODE_ENV !== "production") {
      deleteDevCategory(id);
    }

    try {
      // Check if products exist in category
      const [ebooksCount, coursesCount] = await Promise.all([
        prisma.ebook.count({ where: { categoryId: id } }),
        prisma.course.count({ where: { categoryId: id } }),
      ]);

      if (ebooksCount > 0 || coursesCount > 0) {
        // Deactivate instead of deleting to prevent foreign key errors
        await prisma.category.update({
          where: { id },
          data: { active: false },
        });
        return NextResponse.json({
          success: true,
          message: "Category has linked products, so it was marked inactive instead of deleted.",
          deactivated: true,
        });
      }

      await prisma.category.delete({ where: { id } });
      return NextResponse.json({ success: true, message: "Category deleted successfully" });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB delete category failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to delete category" }, { status: 503 });
      }
      console.warn("Prisma DB delete category fallback:", dbError);
      return NextResponse.json({ success: true, message: "Category deleted successfully" });
    }
  } catch (error) {
    console.error("Error deleting category:", error);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}
