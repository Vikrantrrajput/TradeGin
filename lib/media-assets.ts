import { MediaAssetStatus, MediaPurpose, MediaVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  deleteStorageObject,
  isPrivateStorageKey,
  isPublicStorageKey,
  resolvePublicMediaUrl,
} from "@/lib/storage";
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
  productType: "EBOOK" | "COURSE";
  productId?: string;
}): Promise<ResolvedAssetResult | null> {
  const { assetId, existingKeyOrUrl, expectedPurpose, productType, productId } = params;

  if (assetId) {
    const asset = await prisma.mediaAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset || asset.status !== MediaAssetStatus.READY || asset.purpose !== expectedPurpose) {
      throw new Error(`Invalid or unverified media asset (${expectedPurpose}).`);
    }
    if (
      (productType === "EBOOK" && (asset.courseId || (asset.ebookId && asset.ebookId !== productId)))
    ) {
      throw new Error("Media asset belongs to a different product.");
    }
    if (
      (productType === "COURSE" && (asset.ebookId || (asset.courseId && asset.courseId !== productId)))
    ) {
      throw new Error("Media asset belongs to a different product.");
    }
    if (productId) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data:
          productType === "EBOOK"
            ? { ebookId: productId }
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
    if (productType !== "EBOOK" || expectedPurpose !== MediaPurpose.EBOOK_PDF) {
      throw new Error("Bundled PDFs can only be assigned as eBook PDF documents.");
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

  if (isPrivateStorageKey(trimmed) || isPublicStorageKey(trimmed)) {
    const existing = await prisma.mediaAsset.findUnique({
      where: { objectKey: trimmed },
    });
    if (!existing || existing.status !== MediaAssetStatus.READY) {
      throw new Error("Referenced storage object is not verified or unavailable.");
    }
    if (
      productType === "EBOOK" &&
      (existing.courseId || (existing.ebookId && existing.ebookId !== productId))
    ) {
      throw new Error("Cannot reference another product's uploaded media key.");
    }
    if (
      productType === "COURSE" &&
      (existing.ebookId || (existing.courseId && existing.courseId !== productId))
    ) {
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
  const isBundledPublicCover =
    (expectedPurpose === MediaPurpose.EBOOK_COVER || expectedPurpose === MediaPurpose.COURSE_THUMBNAIL) &&
    /^\/covers\/[a-zA-Z0-9._-]+\.(jpe?g|png|webp)$/i.test(rawExternal) &&
    !rawExternal.includes("..");
  if (!/^https?:\/\//i.test(rawExternal) && !rawExternal.startsWith("/api/media/public?") && !isBundledPublicCover) {
    throw new Error("Invalid media reference. Use an uploaded asset, registered bundled PDF, bundled /covers/ image, or HTTPS URL.");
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
 * Safely deletes replaced or orphaned storage objects when no active product references them.
 */
export async function retireUnusedMediaKeys(candidateKeys: Array<string | null | undefined>) {
  const uniqueKeys = Array.from(
    new Set(
      candidateKeys
        .map((k) => String(k || "").trim())
        .filter((k) => isPrivateStorageKey(k) || isPublicStorageKey(k))
    )
  );

  for (const key of uniqueKeys) {
    const encodedKey = encodeURIComponent(key);
    const [ebRef, csCoverRef, lsRef] = await Promise.all([
      prisma.ebook.count({
        where: {
          OR: [
            { fileKey: key },
            { coverImage: { contains: key } },
            { coverImage: { contains: encodedKey } },
          ],
        },
      }),
      prisma.course.count({
        where: {
          OR: [{ thumbnail: { contains: key } }, { thumbnail: { contains: encodedKey } }],
        },
      }),
      prisma.courseLesson.count({ where: { videoKey: key } }),
    ]);

    if (ebRef + csCoverRef + lsRef > 0) continue;

    const asset = await prisma.mediaAsset.findUnique({
      where: { objectKey: key },
      select: { id: true, visibility: true },
    });

    if (asset) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { status: MediaAssetStatus.DELETED, deletedAt: new Date() },
      });
      await deleteStorageObject(key, asset.visibility);
    } else {
      await deleteStorageObject(
        key,
        isPublicStorageKey(key) ? MediaVisibility.PUBLIC : MediaVisibility.PRIVATE
      );
    }
  }
}
