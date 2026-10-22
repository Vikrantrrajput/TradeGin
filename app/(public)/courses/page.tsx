import Link from "next/link";
import { GraduationCap, Search, Filter, ShieldCheck, PlayCircle, Star, Sparkles } from "lucide-react";
import { CourseCard } from "@/components/products/CourseCard";

const allCourses = [
  {
    id: "cs-1",
    title: "Complete Stock Market & Price Action Masterclass",
    slug: "complete-stock-market-masterclass",
    shortDescription: "From basic candlestick analysis to advanced multi-timeframe swing trading. Step-by-step video curriculum with live market chart breakdowns.",
    price: 2499,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: true,
    lessonCount: 24,
    duration: "12.5 hrs",
  },
  {
    id: "cs-2",
    title: "Bank Nifty & Nifty Intraday Options Playbook",
    slug: "bank-nifty-options-playbook",
    shortDescription: "Actionable intraday scalp setups, open interest analysis, CPR pivots, and strike price selection for index options trading.",
    price: 2999,
    category: { name: "Options Trading", slug: "options-trading" },
    featured: true,
    lessonCount: 18,
    duration: "9.0 hrs",
  },
  {
    id: "cs-3",
    title: "Advanced Institutional Order Flow & Volume Profile",
    slug: "institutional-order-flow",
    shortDescription: "Track Footprint charts, Delta divergence, and Volume-at-Price to identify smart-money accumulation before explosive expansions.",
    price: 3499,
    category: { name: "Order Flow", slug: "order-flow" },
    featured: false,
    lessonCount: 20,
    duration: "11.0 hrs",
  },
  {
    id: "cs-4",
    title: "Algorithmic & Systematic Trading for Beginners",
    slug: "systematic-trading-beginners",
    shortDescription: "Learn how to backtest rules-based strategies in Python/TradingView, calculate drawdowns, and automate execution.",
    price: 2799,
    category: { name: "Algo Trading", slug: "algo-trading" },
    featured: false,
    lessonCount: 16,
    duration: "8.5 hrs",
  },
];

import { getDevCourses } from "@/lib/dev-store";

export const metadata = {
  title: "Trading Video Courses — TradeGin",
  description: "High-definition video courses on Price Action, Options Trading, Order Flow and Quantitative Analysis.",
};

export default function CoursesCatalogPage() {
  const devCourses = getDevCourses().map((c) => ({
    id: c.id,
    title: c.title,
    slug: c.slug,
    shortDescription: c.shortDescription || "",
    price: c.price,
    category: { name: c.category || "Technical Analysis", slug: "technical-analysis" },
    featured: c.featured || false,
    lessonCount: c.lessonsCount || 12,
    duration: c.duration || "8.0 hrs",
  }));

  const coursesList = [...allCourses];
  for (const dc of devCourses) {
    if (!coursesList.some((c) => c.id === dc.id || c.slug === dc.slug)) {
      coursesList.unshift(dc);
    }
  }
  return (
    <div className="bg-slate-50 min-h-screen py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-3">
            <GraduationCap className="w-3.5 h-3.5" /> VIDEO MASTERCLASSES
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Institutional Video Masterclasses
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mt-3">
            Watch over the shoulder of veteran traders as they dissect live Indian market charts, execute risk-defined strategies, and build edge.
          </p>
        </div>

        {/* Categories Bar & Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
              Topic:
            </span>
            <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
              All Courses
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Technical Analysis
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Options Trading
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Order Flow
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Algo Trading
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search courses..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Courses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {coursesList.map((course) => (
            <CourseCard key={course.id} {...course} />
          ))}
        </div>

        {/* Guarantee Banner */}
        <div className="mt-16 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <PlayCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">
                Self-Paced Learning with Dedicated Lesson Tracking
              </h3>
              <p className="text-sm text-slate-600">
                Pick up right where you left off with our built-in progress tracker and stream in 1080p on your desktop, tablet, or phone.
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="shrink-0 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            Create Free Account
          </Link>
        </div>
      </div>
    </div>
  );
}
