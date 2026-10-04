"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  PlayCircle,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Video,
  FileText,
  Award,
  Sparkles,
} from "lucide-react";

const courseLessons = [
  {
    id: "l1",
    title: "1. Market Structure & Auction Theory Foundations",
    duration: "18:45",
    videoUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", // demo embed fallback
    notes: `
### Key Principles of Auction Market Theory:
- Markets exist to facilitate trade between buyers and sellers.
- In equilibrium, price balances around the Point of Control (POC).
- When new information or institutional volume enters, price expands until a counter-reaction defines a new boundary.
    `,
  },
  {
    id: "l2",
    title: "2. Anatomy of Price Delivery: Bids, Asks & Slippage",
    duration: "24:10",
    videoUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    notes: `
### Order Types & Order Book Mechanics:
- Market orders consume limit liquidity at the Best Bid and Best Ask.
- In volatile markets (e.g. Bank Nifty expiry), aggressive market orders suffer slippage.
- Use limit orders for structural entry triggers to ensure favorable risk-reward execution.
    `,
  },
  {
    id: "l3",
    title: "3. Candlestick Geometry: Wicks vs Real Bodies",
    duration: "22:15",
    videoUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    notes: `
### Deciphering the Story Behind Candlesticks:
- Long wicks represent rejection of prices by higher-timeframe participants.
- Strong real-body closures indicate committed directional conviction.
- Always wait for candle completion before acting on perceived breakouts.
    `,
  },
  {
    id: "l4",
    title: "4. Static vs Dynamic Support & Resistance Levels",
    duration: "30:00",
    videoUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    notes: `
### Structural Key Levels:
- Static levels (Previous Day High, Previous Day Low, Weekly Open) provide the most reliable algorithmic reference points.
- Dynamic trendlines often trap retail traders because they are subjective.
    `,
  },
];

export default function CourseLearningPlayerPage() {
  const params = useParams();
  const [activeLessonIdx, setActiveLessonIdx] = useState(0);
  const [completedLessons, setCompletedLessons] = useState<string[]>(["l1", "l2"]);

  const currentLesson = courseLessons[activeLessonIdx] || courseLessons[0];
  const isLessonCompleted = completedLessons.includes(currentLesson.id);

  const toggleComplete = () => {
    if (isLessonCompleted) {
      setCompletedLessons(completedLessons.filter((id) => id !== currentLesson.id));
    } else {
      setCompletedLessons([...completedLessons, currentLesson.id]);
    }
  };

  const handleNext = () => {
    if (activeLessonIdx < courseLessons.length - 1) {
      setActiveLessonIdx(activeLessonIdx + 1);
    }
  };

  const handlePrev = () => {
    if (activeLessonIdx > 0) {
      setActiveLessonIdx(activeLessonIdx - 1);
    }
  };

  const progressPercentage = Math.round((completedLessons.length / courseLessons.length) * 100);

  return (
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
            Complete Stock Market & Price Action Masterclass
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
          {/* 16:9 Video Canvas */}
          <div className="relative aspect-video w-full rounded-3xl bg-black border border-slate-800 overflow-hidden shadow-2xl flex items-center justify-center">
            {/* Embedded player */}
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center mb-4 border border-indigo-500/40">
                <PlayCircle className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1">
                {currentLesson.title}
              </h3>
              <p className="text-xs text-slate-400 mb-4 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Duration: {currentLesson.duration} • 1080p Ultra HD
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 text-xs text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> Lesson stream active
              </div>
            </div>
          </div>

          {/* Action toolbar below player */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-white mb-1">
                {currentLesson.title}
              </h2>
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <span>Duration: {currentLesson.duration}</span>
                <span>•</span>
                <span className={isLessonCompleted ? "text-emerald-400 font-bold" : "text-slate-400"}>
                  {isLessonCompleted ? "Completed" : "Not yet completed"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={toggleComplete}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
                  isLessonCompleted
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                }`}
              >
                {isLessonCompleted ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Completed</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-4 h-4" />
                    <span>Mark Complete</span>
                  </>
                )}
              </button>

              <button
                onClick={handlePrev}
                disabled={activeLessonIdx === 0}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white"
                title="Previous Lesson"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                onClick={handleNext}
                disabled={activeLessonIdx === courseLessons.length - 1}
                className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 text-white"
                title="Next Lesson"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Lesson Study Notes */}
          <div className="mt-8 bg-slate-950 p-6 sm:p-8 rounded-3xl border border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400 mb-4">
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
        </div>

        {/* Right: Playlist Sidebar (30%) */}
        <div className="w-full lg:w-96 bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-800 p-6 flex flex-col justify-between shrink-0">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-sm">Course Curriculum</h3>
              <span className="text-xs text-slate-400">
                {completedLessons.length} / {courseLessons.length} Done
              </span>
            </div>

            <div className="space-y-2">
              {courseLessons.map((l, idx) => {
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
          </div>

          <div className="pt-6 border-t border-slate-800 mt-8 text-center">
            <div className="inline-flex items-center gap-2 text-xs text-slate-400">
              <Award className="w-4 h-4 text-amber-400" />
              <span>Complete all lessons to earn your certificate</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
