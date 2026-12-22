import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { buildProtectedPdfBufferResponse } from "@/lib/bundled-pdfs";
import { prisma } from "@/lib/db";
import {
  createSignedReadUrl,
  extractDbCoverKey,
  isDbCoverKey,
  isDbPdfKey,
  isPrivateStorageKey,
  isPublicStorageKey,
  isStorageConfigured,
  resolvePublicMediaUrl,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    const { searchParams } = new URL(req.url);
    const assetId = searchParams.get("assetId")?.trim();
    const keyParam = searchParams.get("key")?.trim();
    const rawMode = searchParams.get("raw") === "1";

    let objectKey = extractDbCoverKey(keyParam) || keyParam || "";
    let visibility: MediaVisibility =
      isPublicStorageKey(objectKey) || isDbCoverKey(objectKey)
        ? MediaVisibility.PUBLIC
        : MediaVisibility.PRIVATE;
    let contentType: string | undefined;
    let binaryData: Uint8Array | null = null;

    if (assetId) {
      const asset = await prisma.mediaAsset.findUnique({ where: { id: assetId } });
      if (!asset || asset.status !== MediaAssetStatus.READY) {
        return NextResponse.json(
          { error: "Media asset unavailable" },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      objectKey = asset.objectKey;
      visibility = asset.visibility;
      contentType = asset.mimeType;
      binaryData = asset.binaryData;
    }

    if (isDbCoverKey(objectKey)) {
      return NextResponse.json(
        {
          success: true,
          previewUrl: resolvePublicMediaUrl(objectKey),
          visibility: MediaVisibility.PUBLIC,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (isDbPdfKey(objectKey)) {
      if (!binaryData) {
        const asset = await prisma.mediaAsset.findUnique({
          where: { objectKey },
          select: { status: true, visibility: true, binaryData: true },
        });
        if (!asset || asset.status !== MediaAssetStatus.READY || !asset.binaryData) {
          return NextResponse.json(
            { error: "Uploaded PDF asset not found or unavailable." },
            { status: 404, headers: NO_STORE_HEADERS }
          );
        }
        binaryData = asset.binaryData;
        visibility = asset.visibility;
      }

      if (rawMode) {
        return buildProtectedPdfBufferResponse({
          buffer: binaryData,
          rangeHeader: req.headers.get("range"),
        });
      }

      return NextResponse.json(
        {
          success: true,
          previewUrl: `/api/admin/media/preview?key=${encodeURIComponent(objectKey)}&raw=1`,
          visibility,
          expiresInSeconds: 120,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!isPrivateStorageKey(objectKey) && !isPublicStorageKey(objectKey)) {
      return NextResponse.json(
        { error: "Invalid media key" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        { error: "Storage provider not configured", code: "STORAGE_NOT_CONFIGURED" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    if (visibility === MediaVisibility.PUBLIC) {
      return NextResponse.json(
        { success: true, previewUrl: resolvePublicMediaUrl(objectKey), visibility },
        { headers: NO_STORE_HEADERS }
      );
    }

    const previewUrl = await createSignedReadUrl({
      objectKey,
      visibility: MediaVisibility.PRIVATE,
      contentType,
      expiresInSeconds: 120,
    });

    return NextResponse.json(
      { success: true, previewUrl, visibility, expiresInSeconds: 120 },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin media preview failed:", err);
    return NextResponse.json(
      { error: "Failed to generate preview URL" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
