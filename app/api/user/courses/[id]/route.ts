import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { getDevCourseById, getDevCourseBySlug } from "@/lib/dev-store";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Authentication required to access course content." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Missing course identifier" }, { status: 400 });
    }

    const userId = session.user.id;
    const userRole = session.user.role;

    // 1. Server-side entitlement check: must have completed purchase, free product status, or admin role
    const entitlement = await checkProductEntitlement({
      userId,
      productIdOrSlug: id,
      productType: "COURSE",
      userRole,
    });

    if (!entitlement.hasAccess) {
      return NextResponse.json(
        { error: "Access denied. You are not enrolled in this course." },
        { status: 403 }
      );
    }

    // 2. Locate course and protected lessons in PostgreSQL
    let dbCourse: any = null;
    try {
      dbCourse = await prisma.course.findFirst({
        where: {
          OR: [{ id }, { slug: id }],
          active: true,
        },
        include: {
          category: true,
          lessons: {
            orderBy: { lessonOrder: "asc" },
          },
        },
      });
    } catch (err) {
      console.warn("DB query failed in protected course route:", err);
    }

    if (dbCourse) {
      return NextResponse.json({
        success: true,
        course: {
          id: dbCourse.id,
          title: dbCourse.title,
          slug: dbCourse.slug,
          description: dbCourse.description,
          category: dbCourse.category
            ? { id: dbCourse.category.id, name: dbCourse.category.name, slug: dbCourse.category.slug }
            : null,
          thumbnail: dbCourse.thumbnail,
          lessons: dbCourse.lessons.map((ls: any) => ({
            id: ls.id,
            title: ls.title,
            duration: ls.duration || "15:00",
            videoUrl: ls.videoUrl || null,
            content: ls.content || "",
            notes: ls.content || "",
            order: ls.lessonOrder,
            isFree: ls.isFree || false,
          })),
        },
      });
    }

    // 3. In non-production, check local dev-store
    if (process.env.NODE_ENV !== "production") {
      const devCourse = getDevCourseById(id) || getDevCourseBySlug(id);
      if (devCourse) {
        return NextResponse.json({
          success: true,
          course: {
            id: devCourse.id,
            title: devCourse.title,
            slug: devCourse.slug,
            description: devCourse.description || "",
            category: { name: devCourse.category || "Trading", slug: "trading" },
            thumbnail: devCourse.thumbnail || null,
            lessons: (devCourse.lessons || []).map((ls: any, idx: number) => ({
              id: ls.id || `l-${idx + 1}`,
              title: ls.title || `Lesson ${idx + 1}`,
              duration: ls.duration || "20:00",
              videoUrl: ls.videoUrl || "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
              content: ls.content || ls.notes || "",
              notes: ls.content || ls.notes || "",
              order: ls.order || idx + 1,
              isFree: ls.isFree || false,
            })),
          },
        });
      }
    }

    return NextResponse.json(
      { error: "Course not found" },
      { status: 404 }
    );
  } catch (error: any) {
    console.error("Error retrieving protected course:", error);
    return NextResponse.json(
      { error: "Internal server error retrieving protected course" },
      { status: 500 }
    );
  }
}
