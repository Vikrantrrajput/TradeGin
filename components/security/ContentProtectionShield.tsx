"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { ShieldAlert, Lock, EyeOff } from "lucide-react";

interface ContentProtectionShieldProps {
  children: React.ReactNode;
  contentTitle?: string;
  enableBlurOnBlur?: boolean;
  enableWatermark?: boolean;
  enableKeyBlock?: boolean;
}

export function ContentProtectionShield({
  children,
  enableBlurOnBlur = true,
  enableWatermark = true,
  enableKeyBlock = true,
}: ContentProtectionShieldProps) {
  const { data: session } = useSession();
  const [isWindowBlurred, setIsWindowBlurred] = useState(false);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [watermarkPos, setWatermarkPos] = useState({ top: "15%", left: "15%" });
  const containerRef = useRef<HTMLDivElement>(null);

  // Dynamic moving watermark to prevent video/camera recording leaks
  useEffect(() => {
    if (!enableWatermark) return;

    const positions = [
      { top: "12%", left: "15%" },
      { top: "65%", left: "55%" },
      { top: "35%", left: "40%" },
      { top: "78%", left: "20%" },
      { top: "25%", left: "68%" },
      { top: "50%", left: "25%" },
    ];

    let currentIdx = 0;
    const interval = setInterval(() => {
      currentIdx = (currentIdx + 1) % positions.length;
      setWatermarkPos(positions[currentIdx]);
    }, 5000);

    return () => clearInterval(interval);
  }, [enableWatermark]);

  // Screen-capture defense (Snipping Tool, background recording, window blur)
  useEffect(() => {
    if (!enableBlurOnBlur) return;

    const handleBlur = () => {
      setIsWindowBlurred(true);
    };

    const handleFocus = () => {
      setIsWindowBlurred(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsWindowBlurred(true);
      } else {
        setIsWindowBlurred(false);
      }
    };

    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enableBlurOnBlur]);

  // Keyboard shortcut & clipboard defense
  useEffect(() => {
    if (!enableKeyBlock) return;

    const showWarning = (msg: string) => {
      setWarningMessage(msg);
      setTimeout(() => setWarningMessage(null), 3000);
    };

    const clearClipboard = () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText("");
        }
      } catch {}
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      // Block PrintScreen
      if (e.key === "PrintScreen") {
        e.preventDefault();
        clearClipboard();
        showWarning("Screenshots are strictly disabled on TradeGin.");
        setIsWindowBlurred(true);
        setTimeout(() => setIsWindowBlurred(false), 1500);
        return;
      }

      // Block Print (Ctrl+P / Cmd+P)
      if (cmdOrCtrl && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        showWarning("Printing or saving content as PDF is prohibited.");
        return;
      }

      // Block Save (Ctrl+S / Cmd+S)
      if (cmdOrCtrl && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        showWarning("Saving web pages or assets locally is prohibited.");
        return;
      }

      // Block Copy (Ctrl+C / Cmd+C)
      if (cmdOrCtrl && (e.key === "c" || e.key === "C")) {
        e.preventDefault();
        clearClipboard();
        showWarning("Copying text or content from TradeGin is prohibited.");
        return;
      }

      // Block View Source (Ctrl+U / Cmd+U)
      if (cmdOrCtrl && (e.key === "u" || e.key === "U")) {
        e.preventDefault();
        showWarning("Inspecting platform source is disabled.");
        return;
      }

      // Block DevTools shortcuts (F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C)
      if (
        e.key === "F12" ||
        (cmdOrCtrl && e.shiftKey && ["I", "J", "C", "i", "j", "c"].includes(e.key))
      ) {
        e.preventDefault();
        showWarning("Developer console access is disabled for protected assets.");
        return;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      showWarning("Right-click context menu is disabled for content security.");
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      clearClipboard();
      showWarning("Copying content is disabled.");
    };

    const handleCut = (e: ClipboardEvent) => {
      e.preventDefault();
      clearClipboard();
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("cut", handleCut);
    document.addEventListener("dragstart", handleDragStart);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("cut", handleCut);
      document.removeEventListener("dragstart", handleDragStart);
    };
  }, [enableKeyBlock]);

  const rawEmail = session?.user?.email || "";
  const maskedEmail = rawEmail.includes("@")
    ? `${rawEmail.split("@")[0].slice(0, 2)}***@${rawEmail.split("@")[1]}`
    : session?.user?.name || "Licensed Trader";
  const userIdDisplay = session?.user?.id ? `[ID: ${session.user.id.slice(0, 8)}]` : "";

  return (
    <div
      ref={containerRef}
      className="relative w-full select-none drm-protected-content"
      style={{
        userSelect: "none",
        WebkitUserSelect: "none",
        MozUserSelect: "none",
        msUserSelect: "none",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Warning Toast Banner */}
      {warningMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 text-rose-200 border border-rose-700/80 px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{warningMessage}</span>
        </div>
      )}

      {/* Dynamic Moving Forensic Watermark */}
      {enableWatermark && (
        <div
          className="pointer-events-none fixed z-30 transition-all duration-1000 ease-in-out opacity-25 select-none"
          style={{
            top: watermarkPos.top,
            left: watermarkPos.left,
          }}
          aria-hidden="true"
        >
          <div className="bg-slate-950/40 text-slate-300 border border-slate-700/30 px-3 py-1 rounded-full text-[10px] font-mono tracking-widest backdrop-blur-xs flex items-center gap-1.5 shadow-sm">
            <Lock className="w-2.5 h-2.5 text-emerald-400" />
            <span>
              TradeGin • {maskedEmail} {userIdDisplay}
            </span>
          </div>
        </div>
      )}
      <style jsx global>{`
        @media print {
          .drm-protected-content {
            display: none !important;
          }
        }
      `}</style>

      {/* Screen Shield Overlay when user triggers Snipping Tool / switches focus */}
      {isWindowBlurred && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center text-white transition-opacity duration-200">
          <div className="w-16 h-16 rounded-2xl bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mb-4 shadow-lg shadow-rose-900/30">
            <EyeOff className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-white mb-2">
            Protected Educational Content
          </h2>
          <p className="text-sm text-slate-300 max-w-md mb-4 leading-relaxed">
            Content is temporarily hidden because your screen is not focused. Screen recordings, background captures, and external snips are prohibited.
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-xs text-slate-400">
            Click anywhere on this window to resume viewing
          </div>
        </div>
      )}

      {/* Protected Wrapped Children */}
      <div className={isWindowBlurred ? "filter blur-xl pointer-events-none transition-all duration-200" : "transition-all duration-200"}>
        {children}
      </div>
    </div>
  );
}
