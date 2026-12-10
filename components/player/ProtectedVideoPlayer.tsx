"use client";

import { useEffect, useState } from "react";
import { Loader2, PlayCircle, RefreshCw, ShieldAlert } from "lucide-react";

interface ProtectedVideoPlayerProps {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  hasUploadedVideo?: boolean;
  externalVideoUrl?: string | null;
}

export function ProtectedVideoPlayer({
  courseId,
  lessonId,
  lessonTitle,
  hasUploadedVideo,
  externalVideoUrl,
}: ProtectedVideoPlayerProps) {
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<"SIGNED_R2" | "EMBED_OR_URL" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function authorizePlayback() {
      if (!hasUploadedVideo) {
        setMode(externalVideoUrl ? "EMBED_OR_URL" : null);
        setStreamUrl(externalVideoUrl || null);
        setError("");
        return;
      }

      setLoading(true);
      setError("");
      setStreamUrl(null);

      try {
        const res = await fetch(
          `/api/user/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/stream`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok || !data.streamUrl) {
          throw new Error(data.error || "Unable to authorize protected video stream.");
        }
        if (!cancelled) {
          setMode(data.mode === "SIGNED_R2" ? "SIGNED_R2" : "EMBED_OR_URL");
          setStreamUrl(data.streamUrl);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Stream authorization failed.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void authorizePlayback();
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId, hasUploadedVideo, externalVideoUrl, reloadNonce]);

  if (loading) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 text-slate-300">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mb-3" />
        <p className="text-xs font-bold">Authorizing private lesson stream...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-400" />
        <p className="text-xs text-rose-200 font-semibold max-w-md">{error}</p>
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Playback Token
        </button>
      </div>
    );
  }

  if (mode === "SIGNED_R2" && streamUrl) {
    return (
      <video
        key={streamUrl}
        src={streamUrl}
        controls
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture
        playsInline
        preload="metadata"
        onContextMenu={(e) => e.preventDefault()}
        onError={() => setError("Stream session expired or interrupted. Click Refresh Playback Token.")}
        className="w-full h-full object-contain bg-black"
      />
    );
  }

  if (streamUrl) {
    return (
      <iframe
        src={streamUrl}
        title={lessonTitle}
        className="w-full h-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-center">
      <div className="w-16 h-16 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center mb-4 border border-indigo-500/40">
        <PlayCircle className="w-10 h-10" />
      </div>
      <h3 className="text-lg font-bold text-white mb-1">{lessonTitle}</h3>
      <p className="text-xs text-slate-400">No video uploaded for this lesson yet.</p>
    </div>
  );
}
