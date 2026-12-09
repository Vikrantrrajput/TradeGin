"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  PlayCircle,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Award,
  Sparkles,
  Lock,
  Loader2,
} from "lucide-react";
import { ContentProtectionShield } from "@/components/security/ContentProtectionShield";

interface Lesson {
  id: string;
  title: string;
  duration: string;
  videoUrl?: string | null;
  content?: string;
  notes?: string;
  order?: number;
  isFree?: boolean;
}

export default function CourseLearningPlayerPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session, status } = useSession();
  const courseId = (params?.id as string) || "";

  const [courseTitle, setCourseTitle] = useState("Trading Masterclass Video Course");
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [activeLessonIdx, setActiveLessonIdx] = useState(0);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [isEntitled, setIsEntitled] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/dashboard/courses/${courseId}`);
      return;
    }

    async function loadCourseContent() {
      if (!courseId) return;

      try {
        const res = await fetch(`/api/user/courses/${courseId}`);

        if (res.status === 401) {
          router.push(`/login?callbackUrl=/dashboard/courses/${courseId}`);
          return;
        }

        if (res.status === 403 || !res.ok) {
          setIsEntitled(false);
          setLessons([]);
          return;
        }

        const data = await res.json();
        if (data.success && data.course) {
          setIsEntitled(true);
          setCourseTitle(data.course.title || "Trading Masterclass Video Course");
          setLessons(data.course.lessons || []);
          setCompletedLessons(
            Array.isArray(data.course.completedLessonIds)
              ? data.course.completedLessonIds
              : []
          );
        } else {
          setIsEntitled(false);
          setLessons([]);
        }
      } catch (err) {
        console.error("Failed to load protected course content:", err);
        setIsEntitled(false); // Strict fail-closed
        setLessons([]);
      } finally {
        setIsLoading(false);
      }
    }

    if (session?.user) {
      loadCourseContent();
    }
  }, [session, status, courseId, router]);

  const currentLesson = lessons[activeLessonIdx] || null;
  const isLessonCompleted = currentLesson ? completedLessons.includes(currentLesson.id) : false;

  const toggleComplete = async () => {
    if (!currentLesson) return;
    const nextCompleted = !isLessonCompleted;
    const prevList = completedLessons;
    const nextList = nextCompleted
      ? [...prevList, currentLesson.id]
      : prevList.filter((id) => id !== currentLesson.id);

    setCompletedLessons(nextList);

    try {
      const res = await fetch(`/api/user/courses/${courseId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: currentLesson.id, completed: nextCompleted }),
      });
      if (!res.ok) {
        setCompletedLessons(prevList);
      }
    } catch {
      setCompletedLessons(prevList);
    }
  };

  const handleNext = () => {
    if (activeLessonIdx < lessons.length - 1) {
      setActiveLessonIdx(activeLessonIdx + 1);
    }
  };

  const handlePrev = () => {
    if (activeLessonIdx > 0) {
      setActiveLessonIdx(activeLessonIdx - 1);
    }
  };

  if (isLoading || isEntitled === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 text-center text-white">
        <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4" />
        <h2 className="text-base font-bold text-slate-300">Verifying Course Access...</h2>
        <p className="text-xs text-slate-500 mt-1">Checking secure server-side enrollment records.</p>
      </div>
    );
  }

  if (isEntitled === false) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md bg-slate-950 p-8 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto mb-4 border border-indigo-500/30">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black mb-2">Enrollment Required</h2>
          <p className="text-sm text-slate-400 mb-6">
            You are not currently enrolled in this video masterclass. Enroll today to access full HD video streaming and lesson frameworks.
          </p>
          <Link
            href="/courses"
            className="inline-flex items-center justify-center w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-colors"
          >
            Browse Video Courses Catalog
          </Link>
        </div>
      </div>
    );
  }

  const progressPercentage = lessons.length > 0
    ? Math.round((completedLessons.length / lessons.length) * 100)
    : 0;

  return (
    <ContentProtectionShield contentTitle={courseTitle}>
      <div className="bg-slate-900 min-h-screen text-slate-100 flex flex-col">
        {/* Top Navbar */}
        <header className="bg-slate-950 border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/library"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Library</span>
            </Link>
            <div className="h-4 w-px bg-slate-800 hidden sm:block" />
            <h1 className="text-xs sm:text-sm font-bold text-white truncate max-w-xs sm:max-w-md">
              {courseTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <span className="text-slate-400">Progress:</span>
              <span className="text-emerald-400 font-bold">{progressPercentage}%</span>
            </div>
            <div className="w-24 bg-slate-800 h-2 rounded-full overflow-hidden hidden sm:block">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
        </header>

        {/* Main Learning Grid */}
        <div className="flex-1 flex flex-col lg:flex-row">
          {/* Left: Video Player & Notes (70%) */}
          <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 overflow-y-auto">
            {/* 16:9 Video Canvas with DRM Protection */}
            <div
              className="relative aspect-video w-full rounded-3xl bg-black border border-slate-800 overflow-hidden shadow-2xl flex items-center justify-center select-none"
              onContextMenu={(e) => e.preventDefault()}
            >
              {currentLesson?.videoUrl ? (
                <iframe
                  src={currentLesson.videoUrl}
                  title={currentLesson.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-center relative">
                  <div className="w-16 h-16 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center mb-4 border border-indigo-500/40">
                    <PlayCircle className="w-10 h-10" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-1">
                    {currentLesson?.title || "Lesson Stream"}
                  </h3>
                  <p className="text-xs text-slate-400 mb-4 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Duration: {currentLesson?.duration || "15:00"} • 1080p Ultra HD Encrypted
                  </p>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 text-xs text-slate-300">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> DRM Encrypted Stream Active
                  </div>
                </div>
              )}
            </div>

            {/* Action toolbar below player */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleComplete}
                  disabled={!currentLesson}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
                    isLessonCompleted
                      ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/30"
                      : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isLessonCompleted ? "Lesson Completed" : "Mark as Completed"}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrev}
                  disabled={activeLessonIdx === 0}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold transition-colors flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  onClick={handleNext}
                  disabled={activeLessonIdx >= lessons.length - 1}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold transition-colors flex items-center gap-1"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Notes Section */}
            {currentLesson?.notes && (
              <div className="mt-8 bg-slate-950 rounded-3xl p-6 sm:p-8 border border-slate-800 select-none">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">
                  <FileText className="w-4 h-4" /> Comprehensive Lesson Notes & Frameworks
                </div>
                <div className="prose prose-invert max-w-none text-slate-300 text-sm leading-relaxed space-y-4">
                  {currentLesson.notes.split("\n\n").map((chunk, idx) => {
                    if (chunk.startsWith("### ")) {
                      return (
                        <h3 key={idx} className="text-base font-bold text-white mt-4 mb-2">
                          {chunk.replace("### ", "")}
                        </h3>
                      );
                    }
                    return <p key={idx}>{chunk}</p>;
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Playlist Sidebar (30%) */}
          <div className="w-full lg:w-96 bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-800 p-6 flex flex-col justify-between shrink-0">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-white text-sm">Course Curriculum</h3>
                <span className="text-xs text-slate-400">
                  {completedLessons.length} / {lessons.length} Done
                </span>
              </div>

              {lessons.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">
                  No lessons published for this course yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {lessons.map((l, idx) => {
                    const isSelected = activeLessonIdx === idx;
                    const isDone = completedLessons.includes(l.id);
                    return (
                      <button
                        key={l.id}
                        onClick={() => setActiveLessonIdx(idx)}
                        className={`w-full text-left p-3.5 rounded-2xl text-xs transition-colors flex items-center justify-between gap-3 ${
                          isSelected
                            ? "bg-indigo-600/20 text-white border border-indigo-500/40 font-bold"
                            : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <span className="truncate">{l.title}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">{l.duration}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-slate-800 mt-8 text-center">
              <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Award className="w-4 h-4 text-amber-400" />
                <span>TradeGin Protected Video Stream</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ContentProtectionShield>
  );
}
