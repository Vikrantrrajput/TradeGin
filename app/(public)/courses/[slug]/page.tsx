import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { CourseDetailClient, PublicCourseDetail } from "@/components/products/CourseDetailClient";
import { isCoursesModuleEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getActiveCourse(slugOrId: string): Promise<PublicCourseDetail | null> {
  try {
    const dbCourse = await prisma.course.findFirst({
      where: {
        active: true,
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
      include: {
        category: { select: { name: true, slug: true } },
        lessons: {
          select: {
            id: true,
            title: true,
            duration: true,
            isFree: true,
            lessonOrder: true,
          },
          orderBy: { lessonOrder: "asc" },
        },
      },
    });

    if (dbCourse) {
      return {
        id: dbCourse.id,
        title: dbCourse.title,
        slug: dbCourse.slug,
        shortDescription: dbCourse.shortDescription,
        description: dbCourse.description || dbCourse.shortDescription,
        price: Number(dbCourse.price),
        category: dbCourse.category
          ? { name: dbCourse.category.name, slug: dbCourse.category.slug }
          : { name: "Video Masterclass", slug: "video-masterclass" },
        featured: dbCourse.featured,
        duration: "Self-Paced",
        lessons: dbCourse.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          duration: l.duration || "15 mins",
          isFree: l.isFree,
          lessonOrder: l.lessonOrder,
        })),
      };
    }
  } catch (err) {
    console.warn("Prisma course detail lookup error:", err);
  }

  if (process.env.NODE_ENV !== "production") {
    const { getDevCourseBySlug, getDevCourseById } = await import("@/lib/dev-store");
    const devCs = getDevCourseBySlug(slugOrId) || getDevCourseById(slugOrId);
    if (devCs && devCs.active !== false) {
      return {
        id: devCs.id,
        title: devCs.title,
        slug: devCs.slug,
        shortDescription: devCs.shortDescription || "",
        description: devCs.description || devCs.shortDescription || "",
        price: Number(devCs.price),
        category: { name: devCs.category || "Technical Analysis", slug: "technical-analysis" },
        featured: Boolean(devCs.featured),
        duration: devCs.duration || "Self-Paced",
        lessons: (devCs.lessons || []).map(
          (l: { id?: string; title?: string; duration?: string; isFree?: boolean; lessonOrder?: number }, idx: number) => ({
            id: l.id || `ls-${idx + 1}`,
            title: l.title || `Lesson ${idx + 1}`,
            duration: l.duration || "15 mins",
            isFree: Boolean(l.isFree),
            lessonOrder: l.lessonOrder || idx + 1,
          })
        ),
      };
    }
  }

  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = await getActiveCourse(slug);

  if (!course) {
    return { title: "Course Not Found" };
  }

  return {
    title: course.title,
    description: course.shortDescription || course.description.slice(0, 160),
  };
}

export default async function CourseDetailPage({ params }: PageProps) {
  if (!isCoursesModuleEnabled()) {
    notFound();
  }

  const { slug } = await params;
  const course = await getActiveCourse(slug);

  if (!course) {
    notFound();
  }

  return <CourseDetailClient course={course} />;
}
