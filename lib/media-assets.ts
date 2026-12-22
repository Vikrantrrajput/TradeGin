import { MediaAssetStatus, MediaPurpose, MediaVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  deleteStorageObject,
  extractDbCoverKey,
  getMediaQuotaBytes,
  isDbCoverKey,
  isDbPdfKey,
  isPrivateStorageKey,
  isPublicStorageKey,
  resolvePublicMediaUrl,
} from "@/lib/storage";

const SHARED_MEDIA_QUOTA_LOCK_ID = 94200107;

export class MediaQuotaExceededError extends Error {
  usedBytes: number;
  quotaBytes: number;
  constructor(usedBytes: number, quotaBytes: number) {
    const usedMb = (usedBytes / (1024 * 1024)).toFixed(1);
    const quotaMb = (quotaBytes / (1024 * 1024)).toFixed(0);
    super(
      `Media storage quota exceeded (${usedMb} MB used of ${quotaMb} MB limit). Remove or replace unused media before uploading more files.`
    );
    this.name = "MediaQuotaExceededError";
    this.usedBytes = usedBytes;
    this.quotaBytes = quotaBytes;
  }
}

export async function createDbMediaAssetWithQuota(params: {
  purpose: MediaPurpose;
  visibility: MediaVisibility;
  objectKey: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  checksumSha256: string;
  uploadedByUserId: string;
  productId?: string | null;
  enableDedup?: boolean;
  auditAction: string;
}): Promise<{
  deduplicated: boolean;
  assetId: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const {
    purpose,
    visibility,
    objectKey,
    originalName,
    mimeType,
    buffer,
    checksumSha256,
    uploadedByUserId,
    productId,
    enableDedup = true,
    auditAction,
  } = params;

  const isStrategyPurpose =
    purpose === MediaPurpose.STRATEGY_PDF || purpose === MediaPurpose.STRATEGY_COVER;

  return prisma.$transaction(
    async (tx) => {
      // Serialize ALL binary MediaAsset writes (PDFs and covers) across concurrent requests
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SHARED_MEDIA_QUOTA_LOCK_ID})`;

      if (enableDedup) {
        const reusable = await tx.mediaAsset.findFirst({
          where: {
            purpose,
            visibility,
            status: MediaAssetStatus.READY,
            checksumSha256,
            binaryData: { not: null },
            OR: [
              {
                ebookId: null,
                strategyId: null,
                courseId: null,
                uploadedByUserId,
              },
              ...(productId
                ? [isStrategyPurpose ? { strategyId: productId } : { ebookId: productId }]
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
          return {
            deduplicated: true,
            assetId: reusable.id,
            objectKey: reusable.objectKey,
            originalName: reusable.originalName,
            mimeType: reusable.mimeType,
            sizeBytes: reusable.sizeBytes,
          };
        }
      }

      const usageAgg = await tx.mediaAsset.aggregate({
        where: {
          status: { not: MediaAssetStatus.DELETED },
          binaryData: { not: null },
        },
        _sum: { sizeBytes: true },
      });

      const usedBytes = Number(usageAgg._sum.sizeBytes || 0);
      const quotaBytes = getMediaQuotaBytes();

      if (usedBytes + buffer.length > quotaBytes) {
        throw new MediaQuotaExceededError(usedBytes, quotaBytes);
      }

      const created = await tx.mediaAsset.create({
        data: {
          purpose,
          visibility,
          status: MediaAssetStatus.READY,
          objectKey,
          originalName,
          mimeType,
          sizeBytes: buffer.length,
          checksumSha256,
          binaryData: buffer,
          uploadedByUserId,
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

      await tx.auditLog.create({
        data: {
          userId: uploadedByUserId,
          action: auditAction,
          entityType: "MediaAsset",
          entityId: created.id,
          metadata: JSON.stringify({
            purpose,
            objectKey: created.objectKey,
            mimeType: created.mimeType,
            sizeBytes: created.sizeBytes,
            checksumSha256,
          }),
        },
      });

      return {
        deduplicated: false,
        assetId: created.id,
        objectKey: created.objectKey,
        originalName: created.originalName,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}
import {
  extractBundledPdfId,
  isBundledPdfKey,
  makeBundledPdfKey,
  resolveBundledPdfFile,
} from "@/lib/bundled-pdfs";

export interface ResolvedAssetResult {
  objectKey: string;
  publicUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
}

/**
 * Resolves a verified READY MediaAsset or validates that a preserved private key
 * belongs strictly to the same product before linking it.
 */
export async function resolveAndBindMediaAsset(params: {
  assetId?: string | null;
  existingKeyOrUrl?: string | null;
  expectedPurpose: MediaPurpose;
  productType: "EBOOK" | "COURSE" | "STRATEGY";
  productId?: string;
}): Promise<ResolvedAssetResult | null> {
  const { assetId, existingKeyOrUrl, expectedPurpose, productType, productId } = params;

  const isForeignAsset = (asset: {
    ebookId: string | null;
    courseId: string | null;
    strategyId: string | null;
  }) => {
    if (productType === "EBOOK") {
      return Boolean(asset.courseId || asset.strategyId || (asset.ebookId && asset.ebookId !== productId));
    }
    if (productType === "COURSE") {
      return Boolean(asset.ebookId || asset.strategyId || (asset.courseId && asset.courseId !== productId));
    }
    return Boolean(asset.ebookId || asset.courseId || (asset.strategyId && asset.strategyId !== productId));
  };

  if (assetId) {
    const asset = await prisma.mediaAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset || asset.status !== MediaAssetStatus.READY || asset.purpose !== expectedPurpose) {
      throw new Error(`Invalid or unverified media asset (${expectedPurpose}).`);
    }
    if (isForeignAsset(asset)) {
      throw new Error("Media asset belongs to a different product.");
    }
    if (productId) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data:
          productType === "EBOOK"
            ? { ebookId: productId }
            : productType === "STRATEGY"
            ? { strategyId: productId }
            : { courseId: productId },
      });
    }
    return {
      objectKey: asset.objectKey,
      publicUrl:
        asset.visibility === MediaVisibility.PUBLIC
          ? resolvePublicMediaUrl(asset.objectKey)
          : null,
      fileName: asset.originalName,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
    };
  }

  const trimmed = existingKeyOrUrl?.trim();
  if (!trimmed) return null;

  if (isBundledPdfKey(trimmed)) {
    const validEbookPdf = productType === "EBOOK" && expectedPurpose === MediaPurpose.EBOOK_PDF;
    const validStrategyPdf =
      productType === "STRATEGY" && expectedPurpose === MediaPurpose.STRATEGY_PDF;
    if (!validEbookPdf && !validStrategyPdf) {
      throw new Error("Bundled PDFs can only be assigned as eBook or Strategy PDF documents.");
    }
    const bundledId = extractBundledPdfId(trimmed);
    const resolved = bundledId ? await resolveBundledPdfFile(bundledId) : null;
    if (!bundledId || !resolved) {
      throw new Error("Referenced bundled PDF is not registered or unavailable on the server.");
    }
    return {
      objectKey: makeBundledPdfKey(bundledId),
      publicUrl: null,
      fileName: resolved.entry.defaultFileName,
      mimeType: "application/pdf",
      sizeBytes: resolved.sizeBytes,
    };
  }

  const dbCoverKey = extractDbCoverKey(trimmed);
  if (dbCoverKey) {
    const existingCover = await prisma.mediaAsset.findUnique({
      where: { objectKey: dbCoverKey },
    });
    if (
      !existingCover ||
      existingCover.status !== MediaAssetStatus.READY ||
      existingCover.visibility !== MediaVisibility.PUBLIC ||
      !existingCover.binaryData
    ) {
      throw new Error("Referenced cover image asset is missing or unavailable.");
    }
    if (isForeignAsset(existingCover)) {
      throw new Error("Cannot reference another product's uploaded cover asset.");
    }
    if (productId) {
      await prisma.mediaAsset.update({
        where: { id: existingCover.id },
        data:
          productType === "EBOOK"
            ? { ebookId: productId }
            : productType === "STRATEGY"
            ? { strategyId: productId }
            : { courseId: productId },
      });
    }
    return {
      objectKey: existingCover.objectKey,
      publicUrl: resolvePublicMediaUrl(existingCover.objectKey),
      fileName: existingCover.originalName,
      mimeType: existingCover.mimeType,
      sizeBytes: existingCover.sizeBytes,
    };
  }

  if (isDbPdfKey(trimmed)) {
    const validPdfPurpose =
      (productType === "EBOOK" && expectedPurpose === MediaPurpose.EBOOK_PDF) ||
      (productType === "STRATEGY" && expectedPurpose === MediaPurpose.STRATEGY_PDF);
    if (!validPdfPurpose) {
      throw new Error("DB-stored PDFs can only be bound as eBook or Strategy PDFs.");
    }
    const existingPdf = await prisma.mediaAsset.findUnique({
      where: { objectKey: trimmed },
    });
    if (
      !existingPdf ||
      existingPdf.status !== MediaAssetStatus.READY ||
      existingPdf.visibility !== MediaVisibility.PRIVATE ||
      !existingPdf.binaryData
    ) {
      throw new Error("Referenced uploaded PDF asset is missing or unavailable.");
    }
    if (isForeignAsset(existingPdf)) {
      throw new Error("Cannot reference another product's uploaded PDF asset.");
    }
    if (productId) {
      await prisma.mediaAsset.update({
        where: { id: existingPdf.id },
        data:
          productType === "EBOOK"
            ? { ebookId: productId }
            : { strategyId: productId },
      });
    }
    return {
      objectKey: existingPdf.objectKey,
      publicUrl: null,
      fileName: existingPdf.originalName,
      mimeType: existingPdf.mimeType,
      sizeBytes: existingPdf.sizeBytes,
    };
  }

  if (isPrivateStorageKey(trimmed) || isPublicStorageKey(trimmed)) {
    const existing = await prisma.mediaAsset.findUnique({
      where: { objectKey: trimmed },
    });
    if (!existing || existing.status !== MediaAssetStatus.READY) {
      throw new Error("Referenced storage object is not verified or unavailable.");
    }
    if (isForeignAsset(existing)) {
      throw new Error("Cannot reference another product's uploaded media key.");
    }
    return {
      objectKey: existing.objectKey,
      publicUrl:
        existing.visibility === MediaVisibility.PUBLIC
          ? resolvePublicMediaUrl(existing.objectKey)
          : null,
      fileName: existing.originalName,
      mimeType: existing.mimeType,
      sizeBytes: existing.sizeBytes,
    };
  }

  // Legacy external HTTPS URL, internal public media proxy, or bundled public cover image
  const rawExternal = existingKeyOrUrl?.trim() || "";
  const isCoverPurpose =
    expectedPurpose === MediaPurpose.EBOOK_COVER ||
    expectedPurpose === MediaPurpose.STRATEGY_COVER ||
    expectedPurpose === MediaPurpose.COURSE_THUMBNAIL;
  const isBundledPublicCover =
    isCoverPurpose &&
    /^\/covers\/[a-zA-Z0-9._-]+\.(jpe?g|png|webp)$/i.test(rawExternal) &&
    !rawExternal.includes("..");
  if (
    !/^https?:\/\//i.test(rawExternal) &&
    !rawExternal.startsWith("/api/media/public?") &&
    !isBundledPublicCover
  ) {
    throw new Error(
      "Invalid media reference. Use an uploaded asset, registered bundled PDF, bundled /covers/ image, or HTTPS URL."
    );
  }

  return {
    objectKey: rawExternal,
    publicUrl: rawExternal,
    fileName: null,
    mimeType: null,
    sizeBytes: null,
  };
}

/**
 * Safely deletes replaced or orphaned storage / DB-backed media objects when no product references them.
 */
export async function retireUnusedMediaKeys(candidateKeys: Array<string | null | undefined>) {
  const normalizedKeys: string[] = [];
  for (const raw of candidateKeys) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) continue;
    const dbCover = extractDbCoverKey(trimmed);
    if (dbCover) {
      normalizedKeys.push(dbCover);
    } else if (isDbPdfKey(trimmed) || isPrivateStorageKey(trimmed) || isPublicStorageKey(trimmed)) {
      normalizedKeys.push(trimmed);
    }
  }
  const uniqueKeys = Array.from(new Set(normalizedKeys));

  for (const key of uniqueKeys) {
    const encodedKey = encodeURIComponent(key);
    const dbCoverUrl = isDbCoverKey(key)
      ? `/api/media/covers/${key.slice("db-cover/".length)}`
      : null;

    const [ebRef, stRef, csCoverRef, lsRef] = await Promise.all([
      prisma.ebook.count({
        where: {
          OR: [
            { fileKey: key },
            { coverImage: { contains: key } },
            { coverImage: { contains: encodedKey } },
            ...(dbCoverUrl ? [{ coverImage: dbCoverUrl }] : []),
          ],
        },
      }),
      prisma.strategy.count({
        where: {
          OR: [
            { fileKey: key },
            { coverImage: { contains: key } },
            { coverImage: { contains: encodedKey } },
            ...(dbCoverUrl ? [{ coverImage: dbCoverUrl }] : []),
          ],
        },
      }),
      prisma.course.count({
        where: {
          OR: [
            { thumbnail: { contains: key } },
            { thumbnail: { contains: encodedKey } },
            ...(dbCoverUrl ? [{ thumbnail: dbCoverUrl }] : []),
          ],
        },
      }),
      prisma.courseLesson.count({ where: { videoKey: key } }),
    ]);

    if (ebRef + stRef + csCoverRef + lsRef > 0) continue;

    const asset = await prisma.mediaAsset.findUnique({
      where: { objectKey: key },
      select: { id: true, visibility: true },
    });

    if (asset) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data: {
          status: MediaAssetStatus.DELETED,
          deletedAt: new Date(),
          ...(isDbCoverKey(key) || isDbPdfKey(key) ? { binaryData: null } : {}),
        },
      });
      if (!isDbCoverKey(key) && !isDbPdfKey(key)) {
        await deleteStorageObject(key, asset.visibility);
      }
    } else if (!isDbCoverKey(key) && !isDbPdfKey(key)) {
      await deleteStorageObject(
        key,
        isPublicStorageKey(key) ? MediaVisibility.PUBLIC : MediaVisibility.PRIVATE
      );
    }
  }
}
