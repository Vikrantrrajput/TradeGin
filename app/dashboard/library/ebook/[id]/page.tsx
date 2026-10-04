"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Bookmark,
  ZoomIn,
  ZoomOut,
  List,
  CheckCircle,
  Lightbulb,
  AlertTriangle,
} from "lucide-react";

const bookChapters = [
  {
    order: 1,
    title: "Chapter 1: Foundations of Market Structure & Trend",
    content: `
### Understanding the Mechanics of Price Movement

Every price tick on the National Stock Exchange (NSE) is the result of executed transactions between two participants: a buyer and a seller. While retail traders often believe indicators dictate trend direction, in reality, price is driven entirely by order flow imbalances.

#### Key Principles of Market Structure:

1. **Higher Highs (HH) & Higher Lows (HL):** Represents institutional accumulation and bullish order flow continuation.
2. **Lower Highs (LH) & Lower Lows (LL):** Represents institutional distribution and bearish expansion.
3. **Change of Character (CHoCH):** Occurs when price breaches the most recent structural low/high with strong real-body candle closes, signaling that the dominant phase is shifting.

> **Pro Tip:** Never trade a break of structure on lower timeframes (e.g. 1-minute) unless it aligns with the major key liquidity pool on the 1-hour or 15-minute timeframe.
    `,
  },
  {
    order: 2,
    title: "Chapter 2: Support, Resistance & Liquidity Run Mechanics",
    content: `
### Why Most Retail Support & Resistance Fails

Retail textbooks instruct traders to buy at support and sell at resistance. However, market makers and institutional trading algorithms view these obvious swing levels as concentrated pools of stop-loss orders.

#### The Liquidity Sweep Framework:

- **Equal Highs (EQH):** Buy-stop liquidity resides above these double-tops. Institutions often drive price 10–20 points above the highs to trigger retail buy stops before immediately reversing downwards.
- **Equal Lows (EQL):** Sell-stop liquidity rests beneath double-bottoms. A sudden wick sweep followed by an immediate reclaim is your highest-probability reversal trigger.

When trading Nifty or Bank Nifty, identify where retail stop losses are clustered before placing your order.
    `,
  },
  {
    order: 3,
    title: "Chapter 3: Institutional Order Blocks & Imbalances",
    content: `
### Decoding the Footprints of Big Players

An **Order Block (OB)** represents the specific footprint where smart money deployed substantial volume prior to an impulsive price expansion.

#### Criteria for a High-Quality Order Block:
1. It must create a clean **Fair Value Gap (FVG)** or price imbalance immediately following the candle.
2. It must have caused a verified Break of Structure (BOS).
3. The mitigation (retest) of the order block should happen on decreasing volume.
    `,
  },
];

export default function EbookReaderPage() {
  const params = useParams();
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const chapter = bookChapters[currentChapterIdx] || bookChapters[0];

  const handleNext = () => {
    if (currentChapterIdx < bookChapters.length - 1) {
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

  return (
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
              Mastering Price Action Trading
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
            className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 border border-slate-200"
          >
            <List className="w-4 h-4" />
            <span className="hidden sm:inline">Chapters</span>
          </button>
        </div>
      </header>

      {/* Reader Body */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        {/* Chapters Drawer / Sidebar */}
        {sidebarOpen && (
          <aside className="w-72 bg-white border-r border-slate-200 p-6 hidden md:block shrink-0 overflow-y-auto">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">
              Table of Contents
            </h3>
            <div className="space-y-1.5">
              {bookChapters.map((ch, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setCurrentChapterIdx(idx);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`w-full text-left p-3 rounded-xl text-xs transition-colors flex items-start gap-2.5 ${
                    currentChapterIdx === idx
                      ? "bg-emerald-50 text-emerald-800 font-bold border border-emerald-100"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span className="shrink-0 w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center font-bold text-[10px]">
                    {ch.order}
                  </span>
                  <span className="line-clamp-2 leading-relaxed">{ch.title}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Content Viewer */}
        <main className="flex-1 p-6 sm:p-12 lg:p-16 max-w-3xl mx-auto bg-white my-6 rounded-3xl border border-slate-200/80 shadow-sm">
          {/* Chapter header */}
          <div className="pb-6 border-b border-slate-100 mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              Section {chapter.order} of {bookChapters.length}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              {chapter.title}
            </h1>
          </div>

          {/* Chapter Text */}
          <article
            className={`prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-5 ${
              fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-lg" : "text-base"
            }`}
          >
            {chapter.content.split("\n\n").map((block, bIdx) => {
              if (block.startsWith("### ")) {
                return (
                  <h3 key={bIdx} className="text-xl font-bold text-slate-900 mt-6 mb-3">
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
              {currentChapterIdx + 1} / {bookChapters.length}
            </span>

            <button
              onClick={handleNext}
              disabled={currentChapterIdx === bookChapters.length - 1}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-30 hover:bg-emerald-500 transition-colors flex items-center gap-1.5"
            >
              Next Chapter <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
