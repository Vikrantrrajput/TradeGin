import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkProductEntitlement } from "@/lib/services";
import { isDbPdfKey } from "@/lib/storage";
import {
  buildProtectedPdfBufferResponse,
  buildProtectedPdfStreamResponse,
  extractBundledPdfId,
  isBundledPdfKey,
  resolveBundledPdfFile,
} from "@/lib/bundled-pdfs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(
  req: NextRequest,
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
        active: true,
        fileKey: true,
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

    if (isDbPdfKey(dbStrategy.fileKey)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: dbStrategy.fileKey },
        select: { status: true, visibility: true, strategyId: true, binaryData: true },
      });

      if (
        !asset ||
        asset.status !== MediaAssetStatus.READY ||
        asset.visibility !== MediaVisibility.PRIVATE ||
        !asset.binaryData ||
        (asset.strategyId && asset.strategyId !== dbStrategy.id)
      ) {
        return NextResponse.json(
          { error: "Protected strategy PDF is unavailable." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return buildProtectedPdfBufferResponse({
        buffer: asset.binaryData,
        rangeHeader: req.headers.get("range"),
      });
    }

    if (!isBundledPdfKey(dbStrategy.fileKey)) {
      return NextResponse.json(
        { error: "No private PDF is attached to this strategy." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const bundledId = extractBundledPdfId(dbStrategy.fileKey);
    const resolved = bundledId ? await resolveBundledPdfFile(bundledId) : null;
    if (!resolved) {
      return NextResponse.json(
        { error: "Assigned PDF edition is unavailable." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return buildProtectedPdfStreamResponse({
      absolutePath: resolved.absolutePath,
      sizeBytes: resolved.sizeBytes,
      rangeHeader: req.headers.get("range"),
    });
  } catch (err) {
    console.error("Protected bundled strategy PDF stream error:", err);
    return NextResponse.json(
      { error: "Unable to stream protected PDF." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
