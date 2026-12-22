import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { MediaPurpose, MediaVisibility } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin, verifySameOrigin } from "@/lib/api-helpers";
import { createDbMediaAssetWithQuota, MediaQuotaExceededError } from "@/lib/media-assets";
import { matchesExpectedMagicBytes } from "@/lib/storage";

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_INCOMING_COVER_BYTES = 2 * 1024 * 1024; // 2 MB

const COVER_PURPOSES = new Set<MediaPurpose>([
  MediaPurpose.EBOOK_COVER,
  MediaPurpose.STRATEGY_COVER,
  MediaPurpose.COURSE_THUMBNAIL,
]);

export async function POST(req: NextRequest) {
  try {
    const originError = verifySameOrigin(req);
    if (originError) return originError;

    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form-data payload." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const fileEntry = formData.get("file");
    const purposeRaw = String(formData.get("purpose") || MediaPurpose.EBOOK_COVER).trim();

    if (!Object.values(MediaPurpose).includes(purposeRaw as MediaPurpose)) {
      return NextResponse.json(
        { error: "Unsupported cover upload purpose." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const purpose = purposeRaw as MediaPurpose;
    if (!COVER_PURPOSES.has(purpose)) {
      return NextResponse.json(
        { error: "Direct database media upload is only supported for cover images." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "Cover image file is required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawMime = (fileEntry.type || "").trim().toLowerCase();
    const canonicalMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    const ext = ALLOWED_IMAGE_MIME_TO_EXT[rawMime];

    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image format. Allowed formats: JPEG, PNG, and WebP." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json(
        { error: "Uploaded image file is empty." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (fileEntry.size > MAX_INCOMING_COVER_BYTES) {
      return NextResponse.json(
        { error: "Cover image exceeds the 2 MB maximum allowed size." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length <= 0 || buffer.length > MAX_INCOMING_COVER_BYTES) {
      return NextResponse.json(
        { error: "Uploaded cover image size is invalid or exceeds 2 MB." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!matchesExpectedMagicBytes(buffer, canonicalMime)) {
      return NextResponse.json(
        { error: `Invalid or corrupted image file signature for ${canonicalMime}.` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const uuid = crypto.randomUUID();
    const fileNamePart = `${uuid}.${ext}`;
    const objectKey = `db-cover/${fileNamePart}`;
    const safeOriginalName = (fileEntry.name || `cover.${ext}`).slice(0, 200);
    const checksumSha256 = crypto.createHash("sha256").update(buffer).digest("hex");

    const stored = await createDbMediaAssetWithQuota({
      purpose,
      visibility: MediaVisibility.PUBLIC,
      objectKey,
      originalName: safeOriginalName,
      mimeType: canonicalMime,
      buffer,
      checksumSha256,
      uploadedByUserId: session.user.id,
      enableDedup: false,
      auditAction: "ADMIN_COVER_UPLOADED",
    });

    const publicUrl = `/api/media/covers/${stored.objectKey.slice("db-cover/".length)}`;

    return NextResponse.json(
      {
        success: true,
        assetId: stored.assetId,
        objectKey: stored.objectKey,
        publicUrl,
        fileName: stored.originalName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof MediaQuotaExceededError) {
      return NextResponse.json(
        { error: err.message, code: "MEDIA_QUOTA_EXCEEDED" },
        { status: 413, headers: { "Cache-Control": "no-store" } }
      );
    }
    console.error("Admin cover upload failed:", err);
    return NextResponse.json(
      { error: "Failed to store cover image." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
