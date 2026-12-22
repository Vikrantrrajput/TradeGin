"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ProtectedPdfViewerProps {
  ebookId: string;
  ebookTitle: string;
  apiBasePath?: string;
}

type PdfDocumentLike = Awaited<ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]>;
type PdfLoadingTaskLike = ReturnType<typeof import("pdfjs-dist")["getDocument"]>;
type PdfRenderTaskLike = { promise: Promise<unknown>; cancel: () => void };

export function ProtectedPdfViewer({
  ebookId,
  ebookTitle,
  apiBasePath = "/api/user/ebooks",
}: ProtectedPdfViewerProps) {
  const { data: session } = useSession();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PdfDocumentLike | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  // Load PDF document via short-lived server-signed URL
  useEffect(() => {
    let cancelled = false;
    let loadingTask: PdfLoadingTaskLike | null = null;

    async function loadPdf() {
      setLoadingDoc(true);
      setError("");
      try {
        const res = await fetch(`${apiBasePath}/${encodeURIComponent(ebookId)}/pdf`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.signedUrl) {
          throw new Error(data.error || "Unable to authorize PDF document.");
        }

        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const isSameOrigin = typeof data.signedUrl === "string" && data.signedUrl.startsWith("/");
        loadingTask = pdfjsLib.getDocument({
          url: data.signedUrl,
          withCredentials: isSameOrigin,
          standardFontDataUrl: "/standard_fonts/",
          disableAutoFetch: false,
          disableStream: false,
        });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = pdfDoc;
        setNumPages(pdfDoc.numPages);
        setPageNumber((prev) => Math.min(Math.max(1, prev), pdfDoc.numPages));
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load protected PDF.");
        }
      } finally {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [ebookId, apiBasePath, reloadNonce]);

  // Render active page onto canvas with subtle viewer-bound forensic watermark
  useEffect(() => {
    let activeRenderTask: PdfRenderTaskLike | null = null;
    let cancelled = false;

    async function renderPage() {
      const pdfDoc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!pdfDoc || !canvas || numPages === 0) return;

      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        activeRenderTask = page.render({ canvasContext: ctx, canvas, viewport });
        await activeRenderTask.promise;

        // Draw subtle diagonal viewer watermark inside the rendered page bitmap
        const emailRaw = session?.user?.email || "";
        const masked = emailRaw.includes("@")
          ? `${emailRaw.split("@")[0].slice(0, 2)}***@${emailRaw.split("@")[1]}`
          : "Licensed Trader";
        const uid = session?.user?.id ? session.user.id.slice(0, 8) : "session";
        const watermarkText = `TradeGin • ${masked} • ${uid}`;

        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 16px sans-serif";
        ctx.translate(viewport.width / 2, viewport.height / 2);
        ctx.rotate(-Math.PI / 6);
        ctx.textAlign = "center";
        for (let y = -viewport.height; y <= viewport.height; y += 180) {
          ctx.fillText(watermarkText, 0, y);
        }
        ctx.restore();
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name;
        if (name !== "RenderingCancelledException" && !cancelled) {
          setError("Could not render PDF page. Try reloading the session.");
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {}
      }
    };
  }, [pageNumber, scale, numPages, session?.user?.email, session?.user?.id]);

  if (loadingDoc) {
    return (
      <div className="py-20 flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-200 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-3" />
        <p className="text-xs font-bold">Authorizing protected PDF reader...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-white rounded-3xl border border-rose-200 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-slate-900">{error}</p>
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Reading Session
        </button>
      </div>
    );
  }

  return (
    <div
      className="space-y-4 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Protected PDF Controls Bar (explicitly NO Download & NO Print buttons) */}
      <div className="bg-white border border-slate-200 rounded-2xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 sticky top-14 sm:top-16 z-20 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 min-w-0 max-w-full">
          <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="truncate max-w-[230px] sm:max-w-xs">{ebookTitle} — Protected Reader</span>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              disabled={pageNumber <= 1 || renderingPage}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              className="p-2 sm:p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center"
              aria-label="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-700 px-1 whitespace-nowrap">
              {pageNumber} / {numPages}
            </span>

            <button
              type="button"
              disabled={pageNumber >= numPages || renderingPage}
              onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
              className="p-2 sm:p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center"
              aria-label="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:block" />

          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              disabled={scale <= 0.75}
              onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.2).toFixed(2))))}
              className="p-2 sm:p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-bold text-slate-500 w-9 sm:w-10 text-center tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              disabled={scale >= 2.2}
              onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.2).toFixed(2))))}
              className="p-2 sm:p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Rendered PDF Page Canvas */}
      <div className="bg-slate-200/70 rounded-3xl p-3 sm:p-6 flex justify-center overflow-x-auto border border-slate-200">
        <div className="relative shadow-2xl rounded-xl overflow-hidden bg-white shrink-0 max-w-full">
          <canvas
            ref={canvasRef}
            className={scale > 1.25 ? "block" : "max-w-full h-auto block"}
          />
          {renderingPage && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
