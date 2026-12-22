import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaPurpose, MediaVisibility } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin, verifySameOrigin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getMediaQuotaBytes,
  MAX_DB_PDF_BYTES,
  validatePdfBufferStructure,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

const PDF_PURPOSES = new Set<MediaPurpose>([
  MediaPurpose.EBOOK_PDF,
  MediaPurpose.STRATEGY_PDF,
]);

export async function GET() {
  const { session, error } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveAdminError = await verifyLiveDbAdmin(session.user.id);
  if (liveAdminError) return liveAdminError;

  const usageAgg = await prisma.mediaAsset.aggregate({
    where: {
      status: { not: MediaAssetStatus.DELETED },
      binaryData: { not: null },
    },
    _sum: { sizeBytes: true },
  });

  const usedBytes = Number(usageAgg._sum.sizeBytes || 0);
  const quotaBytes = getMediaQuotaBytes();

  return NextResponse.json(
    {
      success: true,
      maxPdfBytes: MAX_DB_PDF_BYTES,
      quotaBytes,
      usedBytes,
      remainingBytes: Math.max(0, quotaBytes - usedBytes),
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const originError = verifySameOrigin(req);
    if (originError) return originError;

    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    const ip = getClientIp(req);
    const rl = await checkRateLimit(`admin-pdf-upload:${session.user.id}:${ip}`, {
      limit: 20,
      windowMs: 60000,
      failClosed: true,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many PDF upload attempts. Please wait a minute and retry." },
        { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form-data payload." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const fileEntry = formData.get("file");
    const purposeRaw = String(formData.get("purpose") || MediaPurpose.EBOOK_PDF).trim();
    const productIdRaw = formData.get("productId");
    const productId =
      typeof productIdRaw === "string" && productIdRaw.trim().length > 0
        ? productIdRaw.trim()
        : null;

    if (!Object.values(MediaPurpose).includes(purposeRaw as MediaPurpose)) {
      return NextResponse.json(
        { error: "Unsupported upload purpose." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const purpose = purposeRaw as MediaPurpose;
    if (!PDF_PURPOSES.has(purpose)) {
      return NextResponse.json(
        { error: "This endpoint only accepts eBook or Strategy PDF uploads." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "PDF file is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const rawMime = (fileEntry.type || "").trim().toLowerCase();
    const fileName = (fileEntry.name || "document.pdf").slice(0, 200);
    if (rawMime && rawMime !== "application/pdf") {
      return NextResponse.json(
        { error: `Invalid file type (${rawMime}). Only PDF documents (application/pdf) are allowed.` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json(
        { error: "Uploaded PDF file is empty." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (fileEntry.size > MAX_DB_PDF_BYTES) {
      return NextResponse.json(
        {
          error: `PDF exceeds the ${(MAX_DB_PDF_BYTES / (1024 * 1024)).toFixed(0)} MB maximum limit for direct database storage.`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const validation = validatePdfBufferStructure(buffer);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const checksumSha256 = crypto.createHash("sha256").update(buffer).digest("hex");

    // Reuse an identical unlinked orphan or same-product READY asset to avoid duplicate DB storage
    const reusable = await prisma.mediaAsset.findFirst({
      where: {
        purpose,
        visibility: MediaVisibility.PRIVATE,
        status: MediaAssetStatus.READY,
        checksumSha256,
        binaryData: { not: null },
        OR: [
          {
            ebookId: null,
            strategyId: null,
            courseId: null,
            uploadedByUserId: session.user.id,
          },
          ...(productId
            ? [purpose === MediaPurpose.EBOOK_PDF ? { ebookId: productId } : { strategyId: productId }]
            : []),
        ],
      },
      select: {
        id: true,
        objectKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
      },
    });

    if (reusable) {
      return NextResponse.json(
        {
          success: true,
          deduplicated: true,
          assetId: reusable.id,
          objectKey: reusable.objectKey,
          publicUrl: null,
          fileName: reusable.originalName,
          mimeType: reusable.mimeType,
          sizeBytes: reusable.sizeBytes,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Check aggregate DB media quota before storing new bytes
    const usageAgg = await prisma.mediaAsset.aggregate({
      where: {
        status: { not: MediaAssetStatus.DELETED },
        binaryData: { not: null },
      },
      _sum: { sizeBytes: true },
    });
    const usedBytes = Number(usageAgg._sum.sizeBytes || 0);
    const quotaBytes = getMediaQuotaBytes();

    if (usedBytes + buffer.length > quotaBytes) {
      const usedMb = (usedBytes / (1024 * 1024)).toFixed(1);
      const quotaMb = (quotaBytes / (1024 * 1024)).toFixed(0);
      return NextResponse.json(
        {
          error: `Media storage quota exceeded (${usedMb} MB used of ${quotaMb} MB limit). Remove or replace unused media before uploading larger files.`,
          code: "MEDIA_QUOTA_EXCEEDED",
        },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }

    const uuid = crypto.randomUUID();
    const objectKey = `db-pdf/${uuid}.pdf`;

    const created = await prisma.mediaAsset.create({
      data: {
        purpose,
        visibility: MediaVisibility.PRIVATE,
        status: MediaAssetStatus.READY,
        objectKey,
        originalName: fileName,
        mimeType: "application/pdf",
        sizeBytes: buffer.length,
        checksumSha256,
        binaryData: buffer,
        uploadedByUserId: session.user.id,
        verifiedAt: new Date(),
      },
      select: {
        id: true,
        objectKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "ADMIN_PDF_UPLOADED",
        entityType: "MediaAsset",
        entityId: created.id,
        metadata: JSON.stringify({
          purpose,
          objectKey: created.objectKey,
          sizeBytes: created.sizeBytes,
          checksumSha256,
        }),
      },
    });

    return NextResponse.json(
      {
        success: true,
        assetId: created.id,
        objectKey: created.objectKey,
        publicUrl: null,
        fileName: created.originalName,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin PDF upload failed:", err);
    return NextResponse.json(
      { error: "Failed to persist uploaded PDF document." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
