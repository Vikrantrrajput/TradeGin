"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  Video,
  XCircle,
} from "lucide-react";

export type UploadPurpose =
  | "EBOOK_COVER"
  | "EBOOK_PDF"
  | "COURSE_THUMBNAIL"
  | "COURSE_VIDEO";

export interface UploadedAssetMeta {
  assetId?: string;
  objectKey?: string;
  publicUrl?: string | null;
  fileName?: string;
  sizeBytes?: number;
}

interface AdminMediaUploaderProps {
  purpose: UploadPurpose;
  label: string;
  accept: string;
  maxSizeMb: number;
  productId?: string | null;
  currentValue?: string | null;
  currentFileName?: string | null;
  currentSizeBytes?: number | null;
  urlPlaceholder?: string;
  helperText?: string;
  accentColor?: "emerald" | "indigo";
  onUploaded: (meta: UploadedAssetMeta) => void;
  onUrlChange?: (url: string) => void;
  onClear?: () => void;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminMediaUploader({
  purpose,
  label,
  accept,
  maxSizeMb,
  productId,
  currentValue,
  currentFileName,
  currentSizeBytes,
  urlPlaceholder = "https://...",
  helperText,
  accentColor = "emerald",
  onUploaded,
  onUrlChange,
  onClear,
}: AdminMediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [showUrlFallback, setShowUrlFallback] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastSelectedFile, setLastSelectedFile] = useState<File | null>(null);
  const [storageConfigured, setStorageConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/uploads/init", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        const ok = Boolean(d.configured);
        setStorageConfigured(ok);
        if (!ok && onUrlChange && (purpose === "EBOOK_COVER" || purpose === "COURSE_THUMBNAIL")) {
          setShowUrlFallback(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [purpose, onUrlChange]);

  const isPrivate = purpose === "EBOOK_PDF" || purpose === "COURSE_VIDEO";
  const isImage = purpose === "EBOOK_COVER" || purpose === "COURSE_THUMBNAIL";
  const accentBtn =
    accentColor === "indigo"
      ? "bg-indigo-600 hover:bg-indigo-500 text-white"
      : "bg-emerald-600 hover:bg-emerald-500 text-white";

  const uploadFile = async (file: File) => {
    setError("");
    setPreviewUrl(null);
    setLastSelectedFile(file);

    const allowedMimes = accept
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("/"));
    if (allowedMimes.length > 0 && file.type && !allowedMimes.includes(file.type.toLowerCase())) {
      setError(`Unsupported file type (${file.type}). Accepted: ${allowedMimes.join(", ")}`);
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      setError(`File size must be between 1 B and ${maxSizeMb} MB.`);
      return;
    }

    setUploading(true);
    setProgress(5);

    try {
      const initRes = await fetch("/api/admin/uploads/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose,
          fileName: file.name,
          mimeType: file.type || (purpose === "EBOOK_PDF" ? "application/pdf" : "application/octet-stream"),
          sizeBytes: file.size,
          productId: productId || undefined,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok || !initData.uploadUrl || !initData.assetId) {
        throw new Error(initData.error || "Unable to initialize secure upload");
      }

      // Direct-to-storage PUT via XHR so large PDFs/videos stream directly to storage with live progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", initData.uploadUrl, true);
        xhr.setRequestHeader(
          "Content-Type",
          file.type || (purpose === "EBOOK_PDF" ? "application/pdf" : "application/octet-stream")
        );
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.min(94, Math.max(10, Math.round((evt.loaded / evt.total) * 90)));
            setProgress(pct);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Storage upload failed (HTTP ${xhr.status}). Check bucket CORS/credentials.`));
          }
        };
        xhr.onerror = () => {
          reject(new Error("Network error uploading directly to storage. Please retry."));
        };
        xhr.send(file);
      });

      setProgress(96);
      const completeRes = await fetch("/api/admin/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: initData.assetId }),
      });
      const completeData = await completeRes.json();
      if (!completeRes.ok || !completeData.success) {
        throw new Error(completeData.error || "Uploaded asset failed server validation");
      }

      setProgress(100);
      onUploaded({
        assetId: completeData.assetId,
        objectKey: completeData.objectKey,
        publicUrl: completeData.publicUrl,
        fileName: completeData.fileName || file.name,
        sizeBytes: completeData.sizeBytes || file.size,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPreview = async () => {
    if (!currentValue) return;
    if (!isPrivate && (currentValue.startsWith("http") || currentValue.startsWith("/api/media/public"))) {
      setPreviewUrl(previewUrl ? null : currentValue);
      return;
    }
    if (previewUrl) {
      setPreviewUrl(null);
      return;
    }
    setPreviewLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/media/preview?key=${encodeURIComponent(currentValue)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.previewUrl) {
        throw new Error(data.error || "Unable to load preview");
      }
      setPreviewUrl(data.previewUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Preview unavailable");
    } finally {
      setPreviewLoading(false);
    }
  };

  const hasCurrent = Boolean(currentValue && currentValue.trim());
  const IconComp = isImage ? ImageIcon : purpose === "EBOOK_PDF" ? FileText : Video;

  return (
    <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <IconComp className="w-3.5 h-3.5 text-slate-500" />
          <span>{label}</span>
          {isPrivate && (
            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-bold">
              PRIVATE BUCKET
            </span>
          )}
        </label>

        {onUrlChange && (
          <button
            type="button"
            onClick={() => setShowUrlFallback((s) => !s)}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline"
          >
            {showUrlFallback ? "Hide URL Input" : "Or Paste External URL"}
          </button>
        )}
      </div>

      {/* File picker & actions */}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadFile(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploading || storageConfigured === false}
          onClick={() => inputRef.current?.click()}
          className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${accentBtn}`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Uploading {progress}%</span>
            </>
          ) : (
            <>
              <UploadCloud className="w-3.5 h-3.5" />
              <span>
                {storageConfigured === false
                  ? "Device Upload Unavailable (R2 Off)"
                  : hasCurrent
                    ? "Replace From Device"
                    : "Upload From Device"}
              </span>
            </>
          )}
        </button>

        {hasCurrent && !uploading && (
          <>
            <button
              type="button"
              disabled={previewLoading}
              onClick={handleOpenPreview}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1"
            >
              {previewLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>{previewUrl ? "Hide Preview" : "Preview"}</span>
            </button>

            {onClear && (
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl(null);
                  setError("");
                  onClear();
                }}
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600"
                title="Remove asset"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}
      </div>

      {storageConfigured === false && (
        <div className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-2 rounded-lg">
          Direct device uploads are disabled because Cloudflare R2 object storage is not configured.
          {isPrivate
            ? " Use Bundled PDF Assignment above or contact the developer to bundle new files."
            : " Enter an HTTPS image URL or a bundled /covers/... path below."}
        </div>
      )}

      {/* Upload progress bar */}
      {uploading && (
        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Current linked status */}
      {hasCurrent && !uploading && (
        <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg break-all">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {currentFileName
              ? `${currentFileName}${currentSizeBytes ? ` (${formatBytes(currentSizeBytes)})` : ""}`
              : currentValue}
          </span>
        </div>
      )}

      {/* Retryable error */}
      {error && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-rose-700 font-semibold bg-rose-50 border border-rose-200 px-2.5 py-2 rounded-lg">
          <div className="flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
          {lastSelectedFile && (
            <button
              type="button"
              onClick={() => void uploadFile(lastSelectedFile)}
              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      )}

      {/* Inline preview */}
      {previewUrl && (
        <div className="pt-1">
          {isImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Asset preview"
              className="max-h-40 rounded-xl border border-slate-200 object-contain bg-white"
            />
          )}
          {purpose === "COURSE_VIDEO" && (
            <video
              src={previewUrl}
              controls
              controlsList="nodownload"
              className="w-full max-h-56 rounded-xl border border-slate-200 bg-black"
            />
          )}
          {purpose === "EBOOK_PDF" && (
            <div className="text-[11px] bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                Short-lived admin preview ready (120s expiry).
              </span>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold"
              >
                Open Signed Preview
              </a>
            </div>
          )}
        </div>
      )}

      {/* Backward-compatible external URL fallback */}
      {showUrlFallback && onUrlChange && (
        <input
          type="url"
          placeholder={urlPlaceholder}
          value={currentValue?.startsWith("http") ? currentValue : ""}
          onChange={(e) => onUrlChange(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      )}

      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}
    </div>
  );
}
