import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { createSignedReadUrl, isDbPdfKey, isPrivateStorageKey, isStorageConfigured } from "@/lib/storage";
import { extractBundledPdfId, isBundledPdfKey, resolveBundledPdfFile } from "@/lib/bundled-pdfs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Authentication required to access this PDF." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Missing eBook identifier" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const entitlement = await checkProductEntitlement({
      userId: session.user.id,
      productIdOrSlug: id,
      productType: "EBOOK",
      userRole: session.user.role,
    });

    if (!entitlement.hasAccess) {
      return NextResponse.json(
        { error: "Access denied. Purchase required to read this eBook." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const dbEbook = await prisma.ebook.findFirst({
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

    if (!dbEbook) {
      return NextResponse.json(
        { error: "eBook not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      !dbEbook.active &&
      entitlement.reason !== "VERIFIED_PURCHASE" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "This eBook is currently unpublished." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!dbEbook.fileKey) {
      return NextResponse.json(
        { error: "No PDF edition is attached to this eBook." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isBundledPdfKey(dbEbook.fileKey)) {
      const bundledId = extractBundledPdfId(dbEbook.fileKey);
      const resolved = bundledId ? await resolveBundledPdfFile(bundledId) : null;
      if (!resolved) {
        return NextResponse.json(
          { error: "Assigned bundled PDF is unavailable." },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }

      return NextResponse.json(
        {
          success: true,
          mode: "BUNDLED_PDF",
          signedUrl: `/api/user/ebooks/${encodeURIComponent(dbEbook.id)}/pdf/file`,
          fileName: dbEbook.fileName || resolved.entry.defaultFileName,
          expiresInSeconds: 300,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isDbPdfKey(dbEbook.fileKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: dbEbook.fileKey },
        select: { id: true, status: true, visibility: true, ebookId: true, originalName: true },
      });

      if (
        !asset ||
        asset.status !== MediaAssetStatus.READY ||
        asset.visibility !== MediaVisibility.PRIVATE ||
        (asset.ebookId && asset.ebookId !== dbEbook.id)
      ) {
        return NextResponse.json(
          { error: "Protected PDF asset is unavailable or mismatched." },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }

      return NextResponse.json(
        {
          success: true,
          mode: "DB_PDF",
          signedUrl: `/api/user/ebooks/${encodeURIComponent(dbEbook.id)}/pdf/file`,
          fileName: dbEbook.fileName || asset.originalName || `${dbEbook.title}.pdf`,
          expiresInSeconds: 300,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isPrivateStorageKey(dbEbook.fileKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: dbEbook.fileKey },
        select: { id: true, status: true, ebookId: true },
      });

      if (asset && (asset.status !== MediaAssetStatus.READY || (asset.ebookId && asset.ebookId !== dbEbook.id))) {
        return NextResponse.json(
          { error: "Protected PDF asset is unavailable or mismatched." },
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

      const signedUrl = await createSignedReadUrl({
        objectKey: dbEbook.fileKey,
        visibility: MediaVisibility.PRIVATE,
        contentType: dbEbook.fileMimeType || "application/pdf",
        expiresInSeconds: 120,
      });

      return NextResponse.json(
        {
          success: true,
          mode: "SIGNED_R2",
          signedUrl,
          fileName: dbEbook.fileName || `${dbEbook.title}.pdf`,
          expiresInSeconds: 120,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (/^https?:\/\//i.test(dbEbook.fileKey)) {
      return NextResponse.json(
        {
          success: true,
          mode: "LEGACY_URL",
          signedUrl: dbEbook.fileKey,
          fileName: dbEbook.fileName || `${dbEbook.title}.pdf`,
          expiresInSeconds: 300,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { error: "Invalid stored PDF reference." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Protected eBook PDF error:", err);
    return NextResponse.json(
      { error: "Unable to authorize PDF reading session." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
