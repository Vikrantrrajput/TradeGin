import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";
import { slugify } from "@/lib/utils";
import { getDevCourses } from "@/lib/dev-store";

export const dynamic = "force-dynamic";

/**
 * Public Courses Catalog Endpoint
 *
 * GET /api/courses
 * GET /api/courses?slug=<slug>
 *
 * Returns only active/published course metadata.
 * SENSITIVE FIELDS EXCLUDED:
 * - Lesson video URLs (videoUrl)
 * - Protected lesson content / transcripts (content)
 * - Private user/student identities
 */
export async function GET(req: NextRequest) {
  try {
    if (!isCoursesModuleEnabled()) {
      return NextResponse.json({
        success: true,
        disabled: true,
        courses: [],
      });
    }

    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug")?.toLowerCase().trim();

    // Query published/active courses from database
    let dbCourses: any[] = [];
    try {
      dbCourses = await prisma.course.findMany({
        where: {
          active: true,
          ...(slug ? { slug } : {}),
        },
        include: {
          category: {
            select: { id: true, name: true, slug: true },
          },
          lessons: {
            select: {
              id: true,
              title: true,
              duration: true,
              lessonOrder: true,
              isFree: true,
              // EXCLUDED: videoUrl, content
            },
            orderBy: { lessonOrder: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    } catch (dbError) {
      console.warn("Prisma public courses query skipped:", dbError);
    }

    // Merge dev-store courses STRICTLY in non-production
    const devCourses =
      process.env.NODE_ENV !== "production"
        ? getDevCourses()
            .filter((c: any) => c.active !== false && (!slug || c.slug === slug || c.id === slug))
            .map((c: any) => ({
              id: c.id,
              title: c.title,
              slug: c.slug,
              shortDescription: c.shortDescription || "",
              description: c.description || c.shortDescription || "",
              price: Number(c.price),
              thumbnail: c.thumbnail || null,
              featured: c.featured || false,
              active: true,
              category: {
                id: slugify(c.category || "Technical Analysis"),
                name: c.category || "Technical Analysis",
                slug: slugify(c.category || "Technical Analysis"),
              },
              studentsCount: 0,
              lessonsCount: c.lessonsCount || (c.lessons?.length || 12),
              duration: c.duration || "8.0 hrs",
              lessons: (c.lessons || []).map((l: any, idx: number) => ({
                id: l.id || `ls-${idx + 1}`,
                title: l.title || `Lesson ${idx + 1}`,
                duration: l.duration || "15 mins",
                lessonOrder: l.lessonOrder || idx + 1,
                isFree: l.isFree ?? (idx === 0),
                // EXCLUDED: videoUrl, content
              })),
              createdAt: c.createdAt || new Date().toISOString(),
            }))
        : [];

    const combined = dbCourses.map((c: any) => ({
      id: c.id,
      title: c.title,
      slug: c.slug,
      shortDescription: c.shortDescription,
      description: c.description || c.shortDescription,
      price: Number(c.price),
      thumbnail: c.thumbnail || null,
      featured: c.featured || false,
      active: true,
      category: c.category ? { id: c.category.id, name: c.category.name, slug: c.category.slug } : null,
      studentsCount: 0,
      lessonsCount: c.lessons?.length || 12,
      duration: "8.0 hrs",
      lessons: c.lessons.map((l: any) => ({
        id: l.id,
        title: l.title,
        duration: l.duration || "15 mins",
        lessonOrder: l.lessonOrder,
        isFree: l.isFree,
      })),
      createdAt: c.createdAt,
    }));

    // Add dev-store courses not already in DB
    for (const devCs of devCourses) {
      if (!combined.some((c: any) => c.id === devCs.id || c.slug === devCs.slug)) {
        combined.push(devCs);
      }
    }

    const filtered = slug
      ? combined.filter((c: any) => c.slug === slug || c.id === slug)
      : combined;

    return NextResponse.json({
      success: true,
      courses: filtered,
      course: slug ? filtered[0] || null : undefined,
    });
  } catch (error) {
    console.error("Public courses fetch error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load public courses catalog" },
      { status: 500 }
    );
  }
}
