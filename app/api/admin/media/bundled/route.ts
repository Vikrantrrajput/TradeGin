import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, verifyLiveDbAdmin } from "@/lib/api-helpers";
import {
  buildProtectedPdfStreamResponse,
  extractBundledPdfId,
  listRegisteredBundledPdfs,
  resolveBundledPdfFile,
} from "@/lib/bundled-pdfs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(req: NextRequest) {
  const { error, session } = await requireAdmin();
  if (error || !session?.user?.id) return error!;

  const liveErr = await verifyLiveDbAdmin(session.user.id);
  if (liveErr) return liveErr;

  try {
    const previewParam = req.nextUrl.searchParams.get("preview");
    if (previewParam) {
      const bundledId = extractBundledPdfId(previewParam);
      const resolved = bundledId ? await resolveBundledPdfFile(bundledId) : null;
      if (!resolved) {
        return NextResponse.json(
          { error: "Bundled PDF asset not found or unavailable." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return buildProtectedPdfStreamResponse({
        absolutePath: resolved.absolutePath,
        sizeBytes: resolved.sizeBytes,
        rangeHeader: req.headers.get("range"),
      });
    }

    const files = await listRegisteredBundledPdfs();
    return NextResponse.json(
      { success: true, files },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin bundled PDF registry error:", err);
    return NextResponse.json(
      { error: "Unable to inspect bundled PDFs." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
