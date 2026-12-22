import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { createSignedReadUrl, isDbPdfKey, isPrivateStorageKey, isStorageConfigured } from "@/lib/storage";
import { extractBundledPdfId, isBundledPdfKey, resolveBundledPdfFile } from "@/lib/bundled-pdfs";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Authentication required to access this PDF." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Missing strategy identifier" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const entitlement = await checkProductEntitlement({
      userId: session.user.id,
      productIdOrSlug: id,
      productType: "STRATEGY",
      userRole: session.user.role,
    });

    if (!entitlement.hasAccess) {
      return NextResponse.json(
        { error: "Access denied. Purchase required to read this strategy PDF." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const dbStrategy = await prisma.strategy.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      select: {
        id: true,
        title: true,
        active: true,
        fileKey: true,
        fileName: true,
        fileMimeType: true,
      },
    });

    if (!dbStrategy) {
      return NextResponse.json(
        { error: "Strategy not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (
      !dbStrategy.active &&
      entitlement.reason !== "VERIFIED_PURCHASE" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "This strategy is currently unpublished." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (!dbStrategy.fileKey) {
      return NextResponse.json(
        { error: "No PDF edition is attached to this strategy." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (isBundledPdfKey(dbStrategy.fileKey)) {
      const bundledId = extractBundledPdfId(dbStrategy.fileKey);
      const resolved = bundledId ? await resolveBundledPdfFile(bundledId) : null;
      if (!resolved) {
        return NextResponse.json(
          { error: "Assigned bundled PDF is unavailable." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          mode: "BUNDLED_PDF",
          signedUrl: `/api/user/strategies/${encodeURIComponent(dbStrategy.id)}/pdf/file`,
          fileName: dbStrategy.fileName || resolved.entry.defaultFileName,
          expiresInSeconds: 300,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (isDbPdfKey(dbStrategy.fileKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: dbStrategy.fileKey },
        select: { id: true, status: true, visibility: true, strategyId: true, originalName: true },
      });

      if (
        !asset ||
        asset.status !== MediaAssetStatus.READY ||
        asset.visibility !== MediaVisibility.PRIVATE ||
        (asset.strategyId && asset.strategyId !== dbStrategy.id)
      ) {
        return NextResponse.json(
          { error: "Protected strategy PDF asset is unavailable or mismatched." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          mode: "DB_PDF",
          signedUrl: `/api/user/strategies/${encodeURIComponent(dbStrategy.id)}/pdf/file`,
          fileName: dbStrategy.fileName || asset.originalName || `${dbStrategy.title}.pdf`,
          expiresInSeconds: 300,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (isPrivateStorageKey(dbStrategy.fileKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: dbStrategy.fileKey },
        select: { id: true, status: true, strategyId: true },
      });

      if (
        asset &&
        (asset.status !== MediaAssetStatus.READY ||
          (asset.strategyId && asset.strategyId !== dbStrategy.id))
      ) {
        return NextResponse.json(
          { error: "Protected PDF asset is unavailable or mismatched." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      if (!isStorageConfigured()) {
        return NextResponse.json(
          {
            error: "Protected storage provider is not configured on the server.",
            code: "STORAGE_NOT_CONFIGURED",
          },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      const signedUrl = await createSignedReadUrl({
        objectKey: dbStrategy.fileKey,
        visibility: MediaVisibility.PRIVATE,
        contentType: dbStrategy.fileMimeType || "application/pdf",
        expiresInSeconds: 120,
      });

      return NextResponse.json(
        {
          success: true,
          mode: "SIGNED_R2",
          signedUrl,
          fileName: dbStrategy.fileName || `${dbStrategy.title}.pdf`,
          expiresInSeconds: 120,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (/^https?:\/\//i.test(dbStrategy.fileKey)) {
      return NextResponse.json(
        {
          success: true,
          mode: "LEGACY_URL",
          signedUrl: dbStrategy.fileKey,
          fileName: dbStrategy.fileName || `${dbStrategy.title}.pdf`,
          expiresInSeconds: 300,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Invalid stored PDF reference." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Protected strategy PDF error:", err);
    return NextResponse.json(
      { error: "Unable to authorize PDF reading session." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
