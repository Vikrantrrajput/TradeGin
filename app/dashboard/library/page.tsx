"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  Download,
  PlayCircle,
  ExternalLink,
  Clock,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

export default function MyLibraryPage() {
  const [activeTab, setActiveTab] = useState<"ebooks" | "courses">("ebooks");

  const myEbooks = [
    {
      id: "eb-1",
      title: "Mastering Price Action Trading in Indian Markets",
      slug: "mastering-price-action-trading",
      category: "Price Action",
      purchasedAt: "12 Oct 2026",
      pages: 184,
      downloadUrl: "#",
    },
  ];

  const myCourses = [
    {
      id: "cs-1",
      title: "Complete Stock Market & Price Action Masterclass",
      slug: "complete-stock-market-masterclass",
      category: "Technical Analysis",
      enrolledAt: "12 Oct 2026",
      completedLessons: 2,
      totalLessons: 24,
      progressPercentage: 8,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          My Learning Library
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Access all your purchased trading eBooks, interactive web readers, and video masterclasses.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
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
      </div>

      {/* Tab 1: eBooks */}
      {activeTab === "ebooks" && (
        <div className="space-y-6">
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
                      Unlocked on {eb.purchasedAt}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">
                    {eb.title}
                  </h3>

                  <p className="text-xs text-slate-500 mb-6">
                    {eb.pages} Pages • Digital Interactive Edition & PDF
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                  <Link
                    href={`/dashboard/library/ebook/${eb.id}`}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center transition-colors shadow-sm"
                  >
                    Open Web Reader
                  </Link>

                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      alert("Offline PDF download initiated.");
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </a>
                </div>
              </div>
            ))}
          </div>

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

      {/* Tab 2: Courses */}
      {activeTab === "courses" && (
        <div className="space-y-6">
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
                      Enrolled on {cs.enrolledAt}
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
