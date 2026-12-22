import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  isDbCoverKey,
  isPublicStorageKey,
  isStorageConfigured,
  readPublicStorageObjectStream,
} from "@/lib/storage";

export async function GET(req: NextRequest) {
  try {
    const key = new URL(req.url).searchParams.get("key")?.trim();

    if (isDbCoverKey(key)) {
      const asset = await prisma.mediaAsset.findUnique({
        where: { objectKey: key },
        select: {
          status: true,
          visibility: true,
          mimeType: true,
          binaryData: true,
        },
      });
      if (
        !asset ||
        asset.status !== MediaAssetStatus.READY ||
        asset.visibility !== MediaVisibility.PUBLIC ||
        !asset.binaryData
      ) {
        return NextResponse.json({ error: "Asset not found" }, { status: 404 });
      }
      return new NextResponse(Buffer.from(asset.binaryData), {
        status: 200,
        headers: {
          "Content-Type": asset.mimeType || "image/jpeg",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (!isPublicStorageKey(key)) {
      return NextResponse.json({ error: "Forbidden or invalid public asset key" }, { status: 403 });
    }

    if (!isStorageConfigured()) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
    }

    const obj = await readPublicStorageObjectStream(key);
    if (!obj.Body) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    const bytes = await obj.Body.transformToByteArray();
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": obj.ContentType || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Public media fetch failed:", err);
    return NextResponse.json({ error: "Asset unavailable" }, { status: 404 });
  }
}
