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
  FileText,
  BookOpen,
} from "lucide-react";
import { ContentProtectionShield } from "@/components/security/ContentProtectionShield";
import { ProtectedPdfViewer } from "@/components/reader/ProtectedPdfViewer";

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
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [isEntitled, setIsEntitled] = useState<boolean | null>(null);
  const [ebookTitle, setEbookTitle] = useState("Trading Educational eBook");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [hasPdf, setHasPdf] = useState(false);
  const [viewMode, setViewMode] = useState<"pdf" | "chapters">("chapters");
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
          setHasPdf(false);
          return;
        }

        const data = await res.json();
        if (data.success && data.ebook) {
          setIsEntitled(true);
          setEbookTitle(data.ebook.title || "Trading Educational eBook");
          const loadedChapters = data.ebook.chapters || [];
          const pdfAvailable = Boolean(data.ebook.hasPdf);
          setChapters(loadedChapters);
          setHasPdf(pdfAvailable);
          setViewMode(pdfAvailable ? "pdf" : "chapters");
        } else {
          setIsEntitled(false);
          setChapters([]);
          setHasPdf(false);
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
        <header className="bg-white border-b border-slate-200 px-3 sm:px-8 py-3 flex items-center justify-between gap-2 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
            <Link
              href="/dashboard/library"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors shrink-0 py-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Exit Reader</span>
            </Link>
            <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-xs font-semibold text-slate-900 truncate min-w-0">
                {ebookTitle}
              </span>
            </div>
          </div>

          {/* Reader Controls */}
          {(!hasPdf || viewMode === "chapters") && (
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFontSize("sm")}
                  className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "sm" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontSize("base")}
                  className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "base" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => setFontSize("lg")}
                  className={`px-2 py-1 text-xs rounded-lg font-bold ${fontSize === "lg" ? "bg-white shadow-xs text-emerald-700" : "text-slate-500"}`}
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="hidden md:inline-flex p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
                title="Toggle Table of Contents"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileTocOpen(!mobileTocOpen)}
                className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                title="Table of Contents"
                aria-label="Toggle Table of Contents"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          )}
        </header>

        {/* Mobile Table of Contents Drawer */}
        {mobileTocOpen && (!hasPdf || viewMode === "chapters") && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileTocOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-slate-200 p-5 flex flex-col justify-between h-full overflow-y-auto shadow-2xl">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Table of Contents
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMobileTocOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
                {chapters.length === 0 ? (
                  <div className="text-xs text-slate-400">No chapters available</div>
                ) : (
                  <nav className="space-y-1.5">
                    {chapters.map((ch, idx) => (
                      <button
                        key={ch.id || ch.order}
                        onClick={() => {
                          setCurrentChapterIdx(idx);
                          setMobileTocOpen(false);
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
          </div>
        )}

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
          <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-8 lg:p-12">
            {hasPdf && chapters.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode("pdf")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                    viewMode === "pdf"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Protected PDF Edition
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("chapters")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                    viewMode === "chapters"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" /> Interactive Chapters ({chapters.length})
                </button>
              </div>
            )}

            {hasPdf && viewMode === "pdf" ? (
              <ProtectedPdfViewer ebookId={ebookId} ebookTitle={ebookTitle} />
            ) : !chapter ? (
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
                <div className="mt-12 sm:mt-16 pt-6 sm:pt-8 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={handlePrev}
                    disabled={currentChapterIdx === 0}
                    className="px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-30 hover:bg-slate-50 transition-colors flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </button>

                  <span className="text-xs text-slate-400 font-semibold">
                    {currentChapterIdx + 1} / {chapters.length}
                  </span>

                  <button
                    onClick={handleNext}
                    disabled={currentChapterIdx >= chapters.length - 1}
                    className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-30 hover:bg-emerald-500 transition-colors flex items-center gap-1.5"
                  >
                    Next <ChevronRight className="w-4 h-4" />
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
