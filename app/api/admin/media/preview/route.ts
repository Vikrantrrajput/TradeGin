import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import {
  createSignedReadUrl,
  isPrivateStorageKey,
  isPublicStorageKey,
  isStorageConfigured,
  resolvePublicMediaUrl,
} from "@/lib/storage";

export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    const { searchParams } = new URL(req.url);
    const assetId = searchParams.get("assetId")?.trim();
    const keyParam = searchParams.get("key")?.trim();

    let objectKey = keyParam || "";
    let visibility: MediaVisibility = isPublicStorageKey(objectKey)
      ? MediaVisibility.PUBLIC
      : MediaVisibility.PRIVATE;
    let contentType: string | undefined;

    if (assetId) {
      const asset = await prisma.mediaAsset.findUnique({ where: { id: assetId } });
      if (!asset || asset.status !== MediaAssetStatus.READY) {
        return NextResponse.json({ error: "Media asset unavailable" }, { status: 404 });
      }
      objectKey = asset.objectKey;
      visibility = asset.visibility;
      contentType = asset.mimeType;
    }

    if (!isPrivateStorageKey(objectKey) && !isPublicStorageKey(objectKey)) {
      return NextResponse.json({ error: "Invalid media key" }, { status: 400 });
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        { error: "Storage provider not configured", code: "STORAGE_NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    if (visibility === MediaVisibility.PUBLIC) {
      return NextResponse.json(
        { success: true, previewUrl: resolvePublicMediaUrl(objectKey), visibility },
        { headers: { "Cache-Control": "no-store" } }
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
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Admin media preview failed:", err);
    return NextResponse.json(
      { error: "Failed to generate preview URL" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
