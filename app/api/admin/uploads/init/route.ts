import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MediaAssetStatus, MediaPurpose } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  createPresignedUploadUrl,
  generateObjectKey,
  isStorageConfigured,
  validateUploadRequest,
} from "@/lib/storage";

const initUploadSchema = z.object({
  purpose: z.nativeEnum(MediaPurpose),
  fileName: z.string().trim().min(1, "File name is required").max(240),
  mimeType: z.string().trim().min(1, "MIME type is required").max(120),
  sizeBytes: z.coerce.number().int().positive("File cannot be empty"),
  productId: z.string().trim().max(100).optional(),
});

export async function GET() {
  const { session, error } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveAdminError = await verifyLiveDbAdmin(session.user.id);
  if (liveAdminError) return liveAdminError;

  return NextResponse.json(
    { configured: isStorageConfigured() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    const ip = getClientIp(req);
    const rl = await checkRateLimit(`admin-upload-init:${session.user.id}:${ip}`, {
      limit: 30,
      windowMs: 60000,
      failClosed: true,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many upload requests. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds), "Cache-Control": "no-store" } }
      );
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        {
          error:
            "Managed object storage is not configured yet. Configure Cloudflare R2 / S3 environment variables before uploading files.",
          code: "STORAGE_NOT_CONFIGURED",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = initUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid upload request" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { purpose, fileName, mimeType, sizeBytes, productId } = parsed.data;
    const validation = validateUploadRequest({ purpose, fileName, mimeType, sizeBytes });
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const normalizedMime = mimeType.toLowerCase();
    const objectKey = generateObjectKey(purpose, fileName, normalizedMime);
    const visibility = validation.rule.visibility;

    const asset = await prisma.mediaAsset.create({
      data: {
        objectKey,
        purpose,
        status: MediaAssetStatus.PENDING,
        visibility,
        mimeType: normalizedMime,
        originalName: fileName.slice(0, 240),
        sizeBytes,
        uploadedByUserId: session.user.id,
        ...(productId && (purpose === MediaPurpose.EBOOK_COVER || purpose === MediaPurpose.EBOOK_PDF)
          ? { ebookId: productId }
          : {}),
        ...(productId && (purpose === MediaPurpose.COURSE_THUMBNAIL || purpose === MediaPurpose.COURSE_VIDEO)
          ? { courseId: productId }
          : {}),
      },
    });

    const uploadUrl = await createPresignedUploadUrl({
      objectKey,
      visibility,
      mimeType: normalizedMime,
      sizeBytes,
      expiresInSeconds: 300,
    });

    return NextResponse.json(
      {
        success: true,
        assetId: asset.id,
        objectKey: asset.objectKey,
        uploadUrl,
        visibility,
        expiresInSeconds: 300,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Admin upload init failed:", err);
    return NextResponse.json(
      { error: "Unable to initialize secure upload" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
