import { NextRequest, NextResponse } from "next/server";
import { MediaAssetStatus, MediaVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isDbCoverKey } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  try {
    const { key } = await context.params;
    const objectKey = `db-cover/${(key || "").trim()}`;

    if (!isDbCoverKey(objectKey)) {
      return NextResponse.json({ error: "Invalid cover asset key" }, { status: 400 });
    }

    const asset = await prisma.mediaAsset.findUnique({
      where: { objectKey },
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
      return NextResponse.json({ error: "Cover image not found" }, { status: 404 });
    }

    return new NextResponse(Buffer.from(asset.binaryData), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType || "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("DB cover media fetch failed:", err);
    return NextResponse.json({ error: "Cover image unavailable" }, { status: 500 });
  }
}
