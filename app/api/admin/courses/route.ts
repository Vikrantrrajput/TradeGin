import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { getDevCourses, createDevCourse } from "@/lib/dev-store";
import { z } from "zod";

const createCourseSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  shortDescription: z.string().min(10, "Short description must be at least 10 characters").max(500),
  description: z.string().min(20, "Detailed description must be at least 20 characters"),
  price: z.number().positive("Price must be a positive number"),
  category: z.string().optional().default("Technical Analysis"),
  thumbnail: z.string().optional().nullable(),
  previewVideoUrl: z.string().optional().nullable(),
  resourcesPdfUrl: z.string().optional().nullable(),
  featured: z.boolean().optional().default(false),
  lessonsCount: z.number().int().positive().optional().default(12),
  duration: z.string().optional().default("8.0 hrs"),
  lessons: z.array(z.object({
    title: z.string(),
    videoUrl: z.string().optional().nullable(),
    duration: z.string().optional().default("15:00"),
    isFree: z.boolean().optional().default(false),
    content: z.string().optional().nullable(),
  })).optional().default([]),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const dbCourses = await prisma.course.findMany({
      include: { category: true, lessons: true },
      orderBy: { createdAt: "desc" },
    });
    const devCourses = getDevCourses();
    const combined = [...dbCourses];
    for (const devCs of devCourses) {
      if (!combined.some((c: any) => c.id === devCs.id || c.slug === devCs.slug)) {
        combined.push({
          id: devCs.id,
          title: devCs.title,
          slug: devCs.slug,
          shortDescription: devCs.shortDescription || "",
          description: devCs.description || "",
          price: devCs.price as any,
          category: { name: devCs.category || "Technical Analysis", slug: slugify(devCs.category || "Technical Analysis") } as any,
          thumbnail: devCs.thumbnail || null,
          featured: devCs.featured || false,
          active: devCs.active ?? true,
          studentsCount: 0,
          lessonsCount: devCs.lessonsCount || 12,
          duration: devCs.duration || "8.0 hrs",
          lessons: devCs.lessons || [],
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any);
      }
    }
    return NextResponse.json({ success: true, courses: combined });
  } catch (error) {
    console.warn("Prisma courses query skipped, loading from dev store:", error);
    const devCourses = getDevCourses().map((devCs) => ({
      id: devCs.id,
      title: devCs.title,
      slug: devCs.slug,
      shortDescription: devCs.shortDescription || "",
      description: devCs.description || "",
      price: devCs.price,
      category: { name: devCs.category || "Technical Analysis", slug: slugify(devCs.category || "Technical Analysis") },
      thumbnail: devCs.thumbnail || null,
      featured: devCs.featured || false,
      active: devCs.active ?? true,
      studentsCount: 0,
      lessonsCount: devCs.lessonsCount || 12,
      duration: devCs.duration || "8.0 hrs",
      lessons: devCs.lessons || [],
    }));
    return NextResponse.json({ success: true, courses: devCourses });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = createCourseSchema.safeParse(body);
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
      thumbnail,
      previewVideoUrl,
      resourcesPdfUrl,
      featured,
      lessonsCount = 12,
      duration = "8.0 hrs",
      lessons = [],
    } = parsed.data;

    let slug = slugify(title);
    const effectiveLessonsCount = lessons.length > 0 ? lessons.length : lessonsCount;

    // Save in dev store to ensure it's always available
    const devCourse = createDevCourse({
      title,
      slug,
      shortDescription,
      description,
      price,
      category: category || "Technical Analysis",
      thumbnail: thumbnail || null,
      previewVideoUrl: previewVideoUrl || null,
      resourcesPdfUrl: resourcesPdfUrl || null,
      featured: featured ?? false,
      active: true,
      lessonsCount: effectiveLessonsCount,
      duration,
      lessons,
    });

    try {
      let attempts = 0;
      while (attempts < 5) {
        const existing = await prisma.course.findUnique({ where: { slug } });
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
              data: { name: category, slug: catSlug, type: "COURSE" },
            });
            categoryId = newCat.id;
          }
        } catch {
          // category link optional
        }
      }

      const newCourse = await prisma.course.create({
        data: {
          title,
          slug,
          shortDescription,
          description,
          price,
          thumbnail: thumbnail || null,
          featured: featured ?? false,
          active: true,
          categoryId,
          lessons: lessons.length > 0 ? {
            create: lessons.map((ls, idx) => ({
              title: ls.title,
              videoUrl: ls.videoUrl || previewVideoUrl || "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
              duration: ls.duration || "15:00",
              isFree: ls.isFree ?? (idx === 0),
              lessonOrder: idx + 1,
              content: ls.content || "",
            })),
          } : undefined,
        },
      });

      return NextResponse.json({
        success: true,
        course: {
          id: newCourse.id,
          title: newCourse.title,
          slug: newCourse.slug,
          price: Number(newCourse.price),
          category: category || "Technical Analysis",
          studentsCount: 0,
          lessonsCount: effectiveLessonsCount,
          active: newCourse.active,
          duration,
          featured: newCourse.featured,
          previewVideoUrl,
          resourcesPdfUrl,
        },
      });
    } catch (dbError) {
      console.warn("Prisma DB create course failed, returning dev store response:", dbError);
      return NextResponse.json({
        success: true,
        course: {
          id: devCourse.id,
          title: devCourse.title,
          slug: devCourse.slug,
          price: devCourse.price,
          category: devCourse.category || "Technical Analysis",
          studentsCount: 0,
          lessonsCount: effectiveLessonsCount,
          active: true,
          duration,
          featured: devCourse.featured ?? false,
          previewVideoUrl,
          resourcesPdfUrl,
        },
      });
    }
  } catch (error) {
    console.error("Error creating course:", error);
    return NextResponse.json({ error: "Failed to create Course. Please check inputs and try again." }, { status: 500 });
  }
}
