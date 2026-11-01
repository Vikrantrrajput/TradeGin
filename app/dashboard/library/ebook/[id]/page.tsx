"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  List,
  CheckCircle,
  Lightbulb,
  Lock,
  Loader2,
} from "lucide-react";
import { ContentProtectionShield } from "@/components/security/ContentProtectionShield";

interface Chapter {
  id: string;
  order: number;
  title: string;
  content: string;
}

export default function EbookReaderPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session, status } = useSession();
  const ebookId = (params?.id as string) || "";

  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isEntitled, setIsEntitled] = useState<boolean | null>(null);
  const [ebookTitle, setEbookTitle] = useState("Trading Educational eBook");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/dashboard/library/ebook/${ebookId}`);
      return;
    }

    async function loadEbookContent() {
      if (!ebookId) return;

      try {
        const res = await fetch(`/api/user/ebooks/${ebookId}`);

        if (res.status === 401) {
          router.push(`/login?callbackUrl=/dashboard/library/ebook/${ebookId}`);
          return;
        }

        if (res.status === 403 || !res.ok) {
          setIsEntitled(false);
          setChapters([]);
          setPdfUrl(null);
          return;
        }

        const data = await res.json();
        if (data.success && data.ebook) {
          setIsEntitled(true);
          setEbookTitle(data.ebook.title || "Trading Educational eBook");
          setChapters(data.ebook.chapters || []);
          setPdfUrl(data.ebook.pdfUrl || null);
        } else {
          setIsEntitled(false);
          setChapters([]);
          setPdfUrl(null);
        }
      } catch (err) {
        console.error("Failed to load protected eBook content:", err);
        setIsEntitled(false); // Strict fail-closed
        setChapters([]);
      } finally {
        setIsLoading(false);
      }
    }

    if (session?.user) {
      loadEbookContent();
    }
  }, [session, status, ebookId, router]);

  const chapter = chapters[currentChapterIdx] || null;

  const handleNext = () => {
    if (currentChapterIdx < chapters.length - 1) {
      setCurrentChapterIdx(currentChapterIdx + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = () => {
    if (currentChapterIdx > 0) {
      setCurrentChapterIdx(currentChapterIdx - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (isLoading || isEntitled === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 text-center text-white">
        <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
        <h2 className="text-base font-bold text-slate-300">Verifying eBook Access...</h2>
        <p className="text-xs text-slate-500 mt-1">Checking secure server-side purchase entitlement.</p>
      </div>
    );
  }

  if (isEntitled === false) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md bg-slate-950 p-8 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/30">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black mb-2">Access Locked</h2>
          <p className="text-sm text-slate-400 mb-6">
            You have not yet purchased this eBook. Please complete purchase to unlock full reader access.
          </p>
          <Link
            href="/ebooks"
            className="inline-flex items-center justify-center w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors"
          >
            Browse eBook Catalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ContentProtectionShield contentTitle={ebookTitle}>
      <div className="bg-slate-50 min-h-screen flex flex-col">
        {/* Top Reader Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3 flex items-center justify-between sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/library"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Exit Reader</span>
            </Link>
            <div className="h-4 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900 truncate max-w-[200px] sm:max-w-md">
                {ebookTitle}
              </span>
            </div>
          </div>

          {/* Reader Controls */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setFontSize("sm")}
                className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "sm" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
              >
                A-
              </button>
              <button
                onClick={() => setFontSize("base")}
                className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "base" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
              >
                A
              </button>
              <button
                onClick={() => setFontSize("lg")}
                className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "lg" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
              >
                A+
              </button>
            </div>

            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
              title="Toggle Table of Contents"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Reader Body Grid */}
        <div className="flex-1 max-w-7xl w-full mx-auto flex">
          {/* Left Table of Contents */}
          {sidebarOpen && (
            <aside className="w-72 bg-white border-r border-slate-200 p-6 flex flex-col justify-between shrink-0 hidden md:flex sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                  Table of Contents
                </h3>
                {chapters.length === 0 ? (
                  <div className="text-xs text-slate-400">No chapters available</div>
                ) : (
                  <nav className="space-y-1.5">
                    {chapters.map((ch, idx) => (
                      <button
                        key={ch.id || ch.order}
                        onClick={() => {
                          setCurrentChapterIdx(idx);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={`w-full text-left p-3 rounded-xl text-xs font-medium transition-colors flex items-center justify-between ${
                          idx === currentChapterIdx
                            ? "bg-emerald-50 text-emerald-900 font-bold border border-emerald-100"
                            : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className="truncate max-w-[180px]">{ch.title}</span>
                        {idx < currentChapterIdx && (
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                      </button>
                    ))}
                  </nav>
                )}
              </div>

              <div className="pt-6 border-t border-slate-100 text-center">
                <span className="text-[11px] text-slate-400 flex items-center justify-center gap-1 font-mono">
                  <Bookmark className="w-3.5 h-3.5 text-emerald-600" /> DRM Protected Edition
                </span>
              </div>
            </aside>
          )}

          {/* Main Reading Area */}
          <main className="flex-1 max-w-3xl mx-auto p-6 sm:p-12 lg:p-16">
            {!chapter ? (
              <div className="text-center py-24 text-slate-400">
                <p className="text-sm">No chapters published for this eBook yet.</p>
              </div>
            ) : (
              <>
                <div className="mb-8">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                    Chapter {chapter.order} of {chapters.length}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
                    {chapter.title}
                  </h1>
                </div>

                {/* Markdown Chapter Content */}
                <article
                  className={`prose prose-slate max-w-none text-slate-800 leading-relaxed space-y-5 ${
                    fontSize === "sm"
                      ? "text-sm leading-6"
                      : fontSize === "lg"
                        ? "text-lg leading-8"
                        : "text-base leading-7"
                  }`}
                >
                  {chapter.content.split("\n\n").map((block, bIdx) => {
                    if (block.startsWith("### ")) {
                      return (
                        <h3 key={bIdx} className="text-xl font-bold text-slate-900 mt-6 mb-2">
                          {block.replace("### ", "")}
                        </h3>
                      );
                    }
                    if (block.startsWith("#### ")) {
                      return (
                        <h4 key={bIdx} className="text-base font-bold text-slate-800 mt-4 mb-2">
                          {block.replace("#### ", "")}
                        </h4>
                      );
                    }
                    if (block.startsWith("> ")) {
                      return (
                        <div
                          key={bIdx}
                          className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3 my-4"
                        >
                          <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                          <div>{block.replace("> ", "")}</div>
                        </div>
                      );
                    }
                    return <p key={bIdx}>{block}</p>;
                  })}
                </article>

                {/* Navigation Controls */}
                <div className="mt-16 pt-8 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={handlePrev}
                    disabled={currentChapterIdx === 0}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-30 hover:bg-slate-50 transition-colors flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" /> Previous Chapter
                  </button>

                  <span className="text-xs text-slate-400 font-semibold">
                    {currentChapterIdx + 1} / {chapters.length}
                  </span>

                  <button
                    onClick={handleNext}
                    disabled={currentChapterIdx >= chapters.length - 1}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-30 hover:bg-emerald-500 transition-colors flex items-center gap-1.5"
                  >
                    Next Chapter <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </main>
        </div>
      </div>
    </ContentProtectionShield>
  );
}
