"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  GraduationCap,
  Download,
  PlayCircle,
  ExternalLink,
  Clock,
  Sparkles,
  CheckCircle2,
  X,
} from "lucide-react";

function LibraryContent() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"ebooks" | "strategies" | "courses">("ebooks");
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);

  const [myEbooks, setMyEbooks] = useState<any[]>([]);
  const [myStrategies, setMyStrategies] = useState<any[]>([]);
  const [myCourses, setMyCourses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (searchParams.get("purchased") === "true") {
      setShowSuccessBanner(true);
    }
    if (searchParams.get("tab") === "strategies") {
      setActiveTab("strategies");
    } else if (searchParams.get("tab") === "courses") {
      setActiveTab("courses");
    }

    async function loadLibrary() {
      try {
        const res = await fetch("/api/user/library");
        if (res.ok) {
          const data = await res.json();
          setMyEbooks(data.ebooks || []);
          setMyStrategies(data.strategies || []);
          setMyCourses(data.courses || []);
        } else {
          setMyEbooks([]);
          setMyStrategies([]);
          setMyCourses([]);
        }
      } catch (err) {
        console.warn("Could not load dynamic user library:", err);
        setMyEbooks([]);
        setMyStrategies([]);
        setMyCourses([]);
      } finally {
        setIsLoading(false);
      }
    }

    loadLibrary();
  }, [searchParams]);

  return (
    <div className="space-y-8">
      {/* Success Confirmation Banner */}
      {showSuccessBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950">
                Payment Successful & Access Granted! 🎉
              </h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                Your educational material has been verified and permanently unlocked in your library. You can start reading or watching immediately.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowSuccessBanner(false)}
            className="text-emerald-700 hover:text-emerald-900 p-1 rounded-lg hover:bg-emerald-100/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          My Learning Library
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Access your purchased trading eBooks, interactive web readers, and video masterclasses.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-1">
        <button
          onClick={() => setActiveTab("ebooks")}
          className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === "ebooks"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>My eBooks ({myEbooks.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("strategies")}
          className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === "strategies"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>My Strategies ({myStrategies.length})</span>
        </button>

        {myCourses.length > 0 && (
          <button
            onClick={() => setActiveTab("courses")}
            className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === "courses"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>My Courses ({myCourses.length})</span>
          </button>
        )}
      </div>

      {/* Tab 1: eBooks */}
      {activeTab === "ebooks" && (
        <div className="space-y-6">
          {myEbooks.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                <BookOpen className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">No eBooks in Your Library Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mb-6">
                Explore our catalog of institutional trading field guides and strategy blueprints.
              </p>
              <Link
                href="/ebooks"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Browse eBook Catalog <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {myEbooks.map((eb) => (
                <div
                  key={eb.id}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-100">
                        {eb.category}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {eb.purchasedAt}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">
                      {eb.title}
                    </h3>

                    <p className="text-xs text-slate-500 mb-6 flex items-center gap-1.5">
                      <span>{eb.pages} Pages</span>
                      <span>•</span>
                      <span className="text-emerald-700 font-medium">In-Platform Protected Reader</span>
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
                    <Link
                      href={`/dashboard/library/ebook/${eb.id}`}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center transition-colors shadow-sm flex items-center justify-center gap-2"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Open Protected Web Reader</span>
                    </Link>
                    <div className="text-[10px] text-center text-slate-400 font-medium">
                      🔒 DRM Encrypted • Read Online Only • Screenshots Disabled
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-slate-100/70 rounded-2xl p-6 border border-slate-200 text-center">
            <h4 className="font-bold text-slate-800 text-sm mb-1">Looking for more trading books?</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-3">
              Explore options strategies, indicators, and market psychology eBooks in our public catalog.
            </p>
            <Link
              href="/ebooks"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
            >
              Browse all eBooks <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Tab 2: Strategies */}
      {activeTab === "strategies" && (
        <div className="space-y-6">
          {myStrategies.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">No Paid Strategies Unlocked Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mb-6">
                Explore our rule-based trading strategies and PDF playbooks in the marketplace.
              </p>
              <Link
                href="/strategies"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Browse Trading Strategies <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {myStrategies.map((st) => (
                <div
                  key={st.id}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-100">
                        {st.category || "Trading Strategy"}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {st.purchasedAt}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">
                      {st.title}
                    </h3>

                    <p className="text-xs text-slate-500 mb-6 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                      {st.market || "All Markets"} • {st.timeframe || "Multi-Timeframe"}
                      {st.pages ? ` • ${st.pages} Pages` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                    <Link
                      href={`/dashboard/library/strategy/${st.id}`}
                      className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-bold text-xs text-center transition-colors"
                    >
                      Open Strategy PDF
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Courses */}
      {activeTab === "courses" && (
        <div className="space-y-6">
          {myCourses.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
                <GraduationCap className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">No Courses Enrolled Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mb-6">
                Enroll in full video masterclasses to build structured trading skills and systematic rules.
              </p>
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Browse Video Courses <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {myCourses.map((cs) => (
                <div
                  key={cs.id}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-100">
                        {cs.category}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {cs.enrolledAt}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">
                      {cs.title}
                    </h3>

                    <div className="my-4">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                        <span>Course Progress</span>
                        <span className="font-bold text-indigo-600">
                          {cs.completedLessons} of {cs.totalLessons} lessons ({cs.progressPercentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-indigo-600 h-full rounded-full transition-all"
                          style={{ width: `${cs.progressPercentage}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <Link
                      href={`/dashboard/courses/${cs.id}`}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold text-center transition-colors shadow-sm flex items-center justify-center gap-2"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>Resume Course</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-slate-100/70 rounded-2xl p-6 border border-slate-200 text-center">
            <h4 className="font-bold text-slate-800 text-sm mb-1">Ready to master a new trading discipline?</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-3">
              Explore advanced options playbooks, order flow, and systematic trading classes.
            </p>
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline"
            >
              Browse all courses <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MyLibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-8 bg-slate-200 rounded w-1/4"></div>
          <div className="h-4 bg-slate-200 rounded w-1/2"></div>
        </div>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
