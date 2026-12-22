import { NextRequest, NextResponse } from "next/server";
import { MediaPurpose } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { isCoursesModuleEnabled } from "@/lib/features";
import { prisma } from "@/lib/db";
import { resolveAndBindMediaAsset, retireUnusedMediaKeys } from "@/lib/media-assets";
import { slugify } from "@/lib/utils";
import { getDevCourses, createDevCourse, updateDevCourse, deleteDevCourse } from "@/lib/dev-store";
import { z } from "zod";

const createCourseSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  shortDescription: z.string().min(10, "Short description must be at least 10 characters").max(500),
  description: z.string().min(20, "Detailed description must be at least 20 characters"),
  price: z.number().positive("Price must be a positive number"),
  category: z.string().optional().default("Technical Analysis"),
  thumbnail: z.string().optional().nullable(),
  thumbnailAssetId: z.string().optional().nullable(),
  previewVideoUrl: z.string().optional().nullable(),
  resourcesPdfUrl: z.string().optional().nullable(),
  featured: z.boolean().optional().default(false),
  lessonsCount: z.number().int().positive().optional().default(12),
  duration: z.string().optional().default("8.0 hrs"),
  lessons: z.array(z.object({
    title: z.string(),
    videoUrl: z.string().optional().nullable(),
    videoKey: z.string().optional().nullable(),
    videoAssetId: z.string().optional().nullable(),
    videoFileName: z.string().optional().nullable(),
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
    return NextResponse.json({ success: true, courses: dbCourses });
  } catch (error) {
    if (process.env.NODE_ENV === "production") {
      console.error("Prisma courses query failed:", error);
      return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
    }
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
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveErr = await verifyLiveDbAdmin(session.user.id);
    if (liveErr) return liveErr;

    if (!isCoursesModuleEnabled()) {
      return NextResponse.json(
        { error: "Courses module is currently disabled. New course creation is temporarily unavailable." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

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
      thumbnailAssetId,
      previewVideoUrl,
      resourcesPdfUrl,
      featured,
      lessonsCount = 12,
      duration = "8.0 hrs",
      lessons = [],
    } = parsed.data;

    let slug = slugify(title);
    const effectiveLessonsCount = lessons.length > 0 ? lessons.length : lessonsCount;

    // Save in dev store ONLY in non-production
    const devCourse =
      process.env.NODE_ENV !== "production"
        ? createDevCourse({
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
          })
        : null;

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

      let resolvedThumbUrl: string | null = thumbnail || null;
      const resolvedLessons: Array<{
        title: string;
        videoUrl: string | null;
        videoKey: string | null;
        videoFileName: string | null;
        videoMimeType: string | null;
        videoSizeBytes: number | null;
        videoAssetId: string | null;
        duration: string;
        isFree: boolean;
        lessonOrder: number;
        content: string;
      }> = [];

      try {
        const boundThumb = await resolveAndBindMediaAsset({
          assetId: thumbnailAssetId,
          existingKeyOrUrl: thumbnail,
          expectedPurpose: MediaPurpose.COURSE_THUMBNAIL,
          productType: "COURSE",
        });
        if (boundThumb) resolvedThumbUrl = boundThumb.publicUrl || boundThumb.objectKey;

        for (let idx = 0; idx < lessons.length; idx++) {
          const ls = lessons[idx];
          const boundVideo = await resolveAndBindMediaAsset({
            assetId: ls.videoAssetId,
            existingKeyOrUrl: ls.videoKey,
            expectedPurpose: MediaPurpose.COURSE_VIDEO,
            productType: "COURSE",
          });
          resolvedLessons.push({
            title: ls.title,
            videoUrl: boundVideo ? null : ls.videoUrl || previewVideoUrl || null,
            videoKey: boundVideo?.objectKey || null,
            videoFileName: boundVideo?.fileName || ls.videoFileName || null,
            videoMimeType: boundVideo?.mimeType || null,
            videoSizeBytes: boundVideo?.sizeBytes || null,
            videoAssetId: ls.videoAssetId || null,
            duration: ls.duration || "15:00",
            isFree: ls.isFree ?? idx === 0,
            lessonOrder: idx + 1,
            content: ls.content || "",
          });
        }
      } catch (assetErr: any) {
        return NextResponse.json(
          { error: assetErr?.message || "Invalid media asset reference" },
          { status: 400 }
        );
      }

      const newCourse = await prisma.course.create({
        data: {
          title,
          slug,
          shortDescription,
          description,
          price,
          thumbnail: resolvedThumbUrl,
          featured: featured ?? false,
          active: true,
          categoryId,
          lessons: resolvedLessons.length > 0 ? {
            create: resolvedLessons.map((ls) => ({
              title: ls.title,
              videoUrl: ls.videoUrl,
              videoKey: ls.videoKey,
              videoFileName: ls.videoFileName,
              videoMimeType: ls.videoMimeType,
              videoSizeBytes: ls.videoSizeBytes,
              duration: ls.duration,
              isFree: ls.isFree,
              lessonOrder: ls.lessonOrder,
              content: ls.content,
            })),
          } : undefined,
        },
        include: { lessons: { orderBy: { lessonOrder: "asc" } } },
      });

      const boundAssetIds = [
        thumbnailAssetId,
        ...resolvedLessons.map((l) => l.videoAssetId),
      ].filter(Boolean) as string[];
      if (boundAssetIds.length > 0) {
        await prisma.mediaAsset.updateMany({
          where: { id: { in: boundAssetIds } },
          data: { courseId: newCourse.id },
        });
      }

      return NextResponse.json({
        success: true,
        course: {
          id: newCourse.id,
          title: newCourse.title,
          slug: newCourse.slug,
          price: Number(newCourse.price),
          thumbnail: newCourse.thumbnail,
          category: category || "Technical Analysis",
          studentsCount: 0,
          lessonsCount: effectiveLessonsCount,
          active: newCourse.active,
          duration,
          featured: newCourse.featured,
          previewVideoUrl,
          resourcesPdfUrl,
          lessons: newCourse.lessons,
        },
      });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production" || !devCourse) {
        console.error("Prisma DB create course failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to create course" }, { status: 503 });
      }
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

export async function PATCH(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveErr = await verifyLiveDbAdmin(session.user.id);
    if (liveErr) return liveErr;

    const body = await req.json();
    const {
      id,
      title,
      shortDescription,
      description,
      price,
      category,
      thumbnail,
      thumbnailAssetId,
      previewVideoUrl,
      resourcesPdfUrl,
      featured,
      active,
      duration,
      lessons,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Course ID is required" }, { status: 400 });
    }

    // Update in dev-store ONLY in non-production
    if (process.env.NODE_ENV !== "production") {
      updateDevCourse(id, {
        ...(title ? { title } : {}),
        ...(shortDescription ? { shortDescription } : {}),
        ...(description ? { description } : {}),
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(category ? { category } : {}),
        ...(thumbnail !== undefined ? { thumbnail } : {}),
        ...(previewVideoUrl !== undefined ? { previewVideoUrl } : {}),
        ...(resourcesPdfUrl !== undefined ? { resourcesPdfUrl } : {}),
        ...(featured !== undefined ? { featured } : {}),
        ...(active !== undefined ? { active } : {}),
        ...(duration ? { duration } : {}),
        ...(lessons ? { lessons, lessonsCount: lessons.length } : {}),
      });
    }

    try {
      let categoryId: string | undefined = undefined;
      if (category) {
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
      }

      const existingCourse = await prisma.course.findUnique({
        where: { id },
        include: { lessons: { select: { videoKey: true } } },
      });

      let resolvedThumbUrl: string | null | undefined = thumbnail;
      let resolvedLessonsPayload: Array<{
        title: string;
        videoUrl: string | null;
        videoKey: string | null;
        videoFileName: string | null;
        videoMimeType: string | null;
        videoSizeBytes: number | null;
        duration: string;
        isFree: boolean;
        lessonOrder: number;
        content: string;
      }> | undefined = undefined;

      try {
        if (thumbnailAssetId || thumbnail !== undefined) {
          const boundThumb = await resolveAndBindMediaAsset({
            assetId: thumbnailAssetId,
            existingKeyOrUrl: thumbnail,
            expectedPurpose: MediaPurpose.COURSE_THUMBNAIL,
            productType: "COURSE",
            productId: id,
          });
          resolvedThumbUrl = boundThumb ? (boundThumb.publicUrl || boundThumb.objectKey) : null;
        }

        if (lessons && Array.isArray(lessons)) {
          resolvedLessonsPayload = [];
          for (let idx = 0; idx < lessons.length; idx++) {
            const ls = lessons[idx];
            const boundVideo = await resolveAndBindMediaAsset({
              assetId: ls.videoAssetId,
              existingKeyOrUrl: ls.videoKey,
              expectedPurpose: MediaPurpose.COURSE_VIDEO,
              productType: "COURSE",
              productId: id,
            });
            resolvedLessonsPayload.push({
              title: ls.title,
              videoUrl: boundVideo ? null : ls.videoUrl || previewVideoUrl || null,
              videoKey: boundVideo?.objectKey || null,
              videoFileName: boundVideo?.fileName || ls.videoFileName || null,
              videoMimeType: boundVideo?.mimeType || null,
              videoSizeBytes: boundVideo?.sizeBytes || null,
              duration: ls.duration || "15:00",
              isFree: ls.isFree ?? idx === 0,
              lessonOrder: idx + 1,
              content: ls.content || "",
            });
          }
        }
      } catch (assetErr: any) {
        return NextResponse.json(
          { error: assetErr?.message || "Invalid media asset reference" },
          { status: 400 }
        );
      }

      const updated = await prisma.course.update({
        where: { id },
        data: {
          ...(title ? { title } : {}),
          ...(shortDescription ? { shortDescription } : {}),
          ...(description ? { description } : {}),
          ...(price !== undefined ? { price: Number(price) } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(resolvedThumbUrl !== undefined ? { thumbnail: resolvedThumbUrl } : {}),
          ...(featured !== undefined ? { featured } : {}),
          ...(active !== undefined ? { active } : {}),
          ...(resolvedLessonsPayload
            ? {
                lessons: {
                  deleteMany: {},
                  create: resolvedLessonsPayload,
                },
              }
            : {}),
        },
        include: { lessons: { orderBy: { lessonOrder: "asc" } } },
      });

      if (existingCourse) {
        const retired: Array<string | null> = [];
        if (resolvedThumbUrl !== undefined && existingCourse.thumbnail && existingCourse.thumbnail !== updated.thumbnail) {
          retired.push(existingCourse.thumbnail);
        }
        if (resolvedLessonsPayload) {
          const nextKeys = new Set(resolvedLessonsPayload.map((l) => l.videoKey).filter(Boolean));
          for (const oldLs of existingCourse.lessons) {
            if (oldLs.videoKey && !nextKeys.has(oldLs.videoKey)) {
              retired.push(oldLs.videoKey);
            }
          }
        }
        if (retired.length > 0) {
          await retireUnusedMediaKeys(retired);
        }
      }

      return NextResponse.json({ success: true, course: updated });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB update course failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to update course" }, { status: 503 });
      }
      console.warn("Prisma DB update course fallback:", dbError);
      return NextResponse.json({ success: true, message: "Course updated successfully" });
    }
  } catch (error) {
    console.error("Error updating course:", error);
    return NextResponse.json({ error: "Failed to update Course" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing Course ID" }, { status: 400 });
    }

    if (process.env.NODE_ENV !== "production") {
      deleteDevCourse(id);
    }

    try {
      // Check if purchases exist
      const purchasesCount = await prisma.purchase.count({
        where: { productId: id, productType: "COURSE" },
      });

      if (purchasesCount > 0) {
        // Soft delete / unpublish
        await prisma.course.update({
          where: { id },
          data: { active: false },
        });
        return NextResponse.json({
          success: true,
          message: "Course has existing purchases, so it was unpublished instead of deleted.",
          unreleased: true,
        });
      }

      const existingCourse = await prisma.course.findUnique({
        where: { id },
        include: { lessons: { select: { videoKey: true } } },
      });

      await prisma.course.delete({ where: { id } });
      if (existingCourse) {
        await retireUnusedMediaKeys([
          existingCourse.thumbnail,
          ...existingCourse.lessons.map((l) => l.videoKey),
        ]);
      }
      return NextResponse.json({ success: true, message: "Course deleted successfully" });
    } catch (dbError) {
      if (process.env.NODE_ENV === "production") {
        console.error("Prisma DB delete course failed:", dbError);
        return NextResponse.json({ error: "Database unavailable to delete course" }, { status: 503 });
      }
      console.warn("Prisma DB delete course fallback:", dbError);
      return NextResponse.json({ success: true, message: "Course deleted successfully" });
    }
  } catch (error) {
    console.error("Error deleting course:", error);
    return NextResponse.json({ error: "Failed to delete Course" }, { status: 500 });
  }
}
