import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { createSignedReadUrl, isPrivateStorageKey, isStorageConfigured } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; lessonId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Sign in to access course lessons." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id, lessonId } = await context.params;
    if (!id || !lessonId) {
      return NextResponse.json(
        { error: "Missing course or lesson identifier" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const dbCourse = await prisma.course.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      select: { id: true, active: true, price: true },
    });

    if (!dbCourse) {
      return NextResponse.json(
        { error: "Course not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Bind lesson strictly to dbCourse.id so asset/lesson IDs cannot be swapped across products
    const lesson = await prisma.courseLesson.findFirst({
      where: { id: lessonId, courseId: dbCourse.id },
      select: {
        id: true,
        courseId: true,
        title: true,
        isFree: true,
        videoUrl: true,
        videoKey: true,
        videoMimeType: true,
      },
    });

    if (!lesson) {
      return NextResponse.json(
        { error: "Lesson does not belong to this course." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const entitlement = await checkProductEntitlement({
      userId: session.user.id,
      productIdOrSlug: dbCourse.id,
      productType: "COURSE",
      userRole: session.user.role,
    });

    const isFreeActivePreview = dbCourse.active && lesson.isFree;
    if (!entitlement.hasAccess && !isFreeActivePreview) {
      return NextResponse.json(
        { error: "Access denied. Course enrollment required to stream this lesson." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      !dbCourse.active &&
      entitlement.reason !== "VERIFIED_PURCHASE" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "This course is currently unpublished." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isPrivateStorageKey(lesson.videoKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: lesson.videoKey },
        select: { id: true, status: true, courseId: true },
      });

      if (asset && (asset.status !== MediaAssetStatus.READY || (asset.courseId && asset.courseId !== dbCourse.id))) {
        return NextResponse.json(
          { error: "Protected lesson video is unavailable or mismatched." },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (!isStorageConfigured()) {
        return NextResponse.json(
          {
            error: "Protected storage provider is not configured on the server.",
            code: "STORAGE_NOT_CONFIGURED",
          },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }

      const streamUrl = await createSignedReadUrl({
        objectKey: lesson.videoKey,
        visibility: MediaVisibility.PRIVATE,
        contentType: lesson.videoMimeType || "video/mp4",
        expiresInSeconds: 180,
      });

      return NextResponse.json(
        {
          success: true,
          mode: "SIGNED_R2",
          streamUrl,
          mimeType: lesson.videoMimeType || "video/mp4",
          expiresInSeconds: 180,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (lesson.videoUrl) {
      return NextResponse.json(
        {
          success: true,
          mode: "EMBED_OR_URL",
          streamUrl: lesson.videoUrl,
          mimeType: null,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { error: "No video source attached to this lesson." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Protected course video stream error:", err);
    return NextResponse.json(
      { error: "Unable to authorize video playback." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
