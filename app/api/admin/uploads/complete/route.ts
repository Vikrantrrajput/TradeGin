import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import {
  deleteStorageObject,
  isStorageConfigured,
  MEDIA_RULES,
  resolvePublicMediaUrl,
  verifyUploadedObject,
} from "@/lib/storage";

const completeSchema = z.object({
  assetId: z.string().trim().min(1, "assetId is required"),
});

export async function POST(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveAdminError = await verifyLiveDbAdmin(session.user.id);
    if (liveAdminError) return liveAdminError;

    if (!isStorageConfigured()) {
      return NextResponse.json(
        { error: "Managed object storage is not configured.", code: "STORAGE_NOT_CONFIGURED" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = completeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid completion request" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const asset = await prisma.mediaAsset.findUnique({
      where: { id: parsed.data.assetId },
    });

    if (!asset) {
      return NextResponse.json(
        { error: "Upload asset record not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (asset.uploadedByUserId !== session.user.id) {
      return NextResponse.json(
        { error: "Upload ownership mismatch" },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (asset.status === MediaAssetStatus.READY) {
      return NextResponse.json(
        {
          success: true,
          idempotent: true,
          assetId: asset.id,
          objectKey: asset.objectKey,
          visibility: asset.visibility,
          fileName: asset.originalName,
          mimeType: asset.mimeType,
          sizeBytes: asset.sizeBytes,
          publicUrl:
            asset.visibility === MediaVisibility.PUBLIC
              ? resolvePublicMediaUrl(asset.objectKey)
              : null,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (asset.status !== MediaAssetStatus.PENDING) {
      return NextResponse.json(
        { error: `Cannot verify upload from ${asset.status} state.` },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rule = MEDIA_RULES[asset.purpose];
    const verified = await verifyUploadedObject({
      objectKey: asset.objectKey,
      visibility: asset.visibility,
      expectedMime: asset.mimeType,
      maxBytes: rule.maxBytes,
    });

    if (!verified.ok) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { status: MediaAssetStatus.FAILED },
      });
      await deleteStorageObject(asset.objectKey, asset.visibility);
      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "MEDIA_UPLOAD_VERIFICATION_FAILED",
          entityType: "MediaAsset",
          entityId: asset.id,
          metadata: JSON.stringify({ purpose: asset.purpose, reason: verified.error }),
        },
      });
      return NextResponse.json(
        { error: verified.error },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const updated = await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        status: MediaAssetStatus.READY,
        sizeBytes: verified.sizeBytes,
        verifiedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "MEDIA_UPLOAD_COMPLETED",
        entityType: "MediaAsset",
        entityId: updated.id,
        metadata: JSON.stringify({
          purpose: updated.purpose,
          visibility: updated.visibility,
          mimeType: updated.mimeType,
          sizeBytes: updated.sizeBytes,
        }),
      },
    });

    return NextResponse.json(
      {
        success: true,
        assetId: updated.id,
        objectKey: updated.objectKey,
        visibility: updated.visibility,
        fileName: updated.originalName,
        mimeType: updated.mimeType,
        sizeBytes: updated.sizeBytes,
        publicUrl:
          updated.visibility === MediaVisibility.PUBLIC
            ? resolvePublicMediaUrl(updated.objectKey)
            : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Admin upload complete failed:", err);
    return NextResponse.json(
      { error: "Failed to verify uploaded media" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
