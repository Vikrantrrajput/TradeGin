"use client";

import { useState } from "react";
import { GraduationCap, Plus, Edit2, Trash2, Eye, Clock, Video } from "lucide-react";
import Link from "next/link";

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState([
    {
      id: "cs-1",
      title: "Complete Stock Market & Price Action Masterclass",
      slug: "complete-stock-market-masterclass",
      price: 2499,
      category: "Technical Analysis",
      studentsCount: 1420,
      lessonsCount: 24,
      active: true,
      duration: "12.5 hrs",
    },
    {
      id: "cs-2",
      title: "Bank Nifty & Nifty Intraday Options Playbook",
      slug: "bank-nifty-options-playbook",
      price: 2999,
      category: "Options Trading",
      studentsCount: 1108,
      lessonsCount: 18,
      active: true,
      duration: "9.0 hrs",
    },
    {
      id: "cs-3",
      title: "Advanced Institutional Order Flow & Volume Profile",
      slug: "institutional-order-flow",
      price: 3499,
      category: "Order Flow",
      studentsCount: 380,
      lessonsCount: 20,
      active: true,
      duration: "11.0 hrs",
    },
  ]);

  const toggleActive = (id: string) => {
    setCourses(courses.map((cs) => (cs.id === id ? { ...cs, active: !cs.active } : cs)));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Video Courses Management
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Manage course curriculum, video stream links, modules, and pricing.
          </p>
        </div>

        <button
          onClick={() => alert("Open New Course Modal")}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Course</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">Course Title</th>
                <th className="py-4 px-6">Category</th>
                <th className="py-4 px-6">Lessons & Duration</th>
                <th className="py-4 px-6">Price</th>
                <th className="py-4 px-6">Students</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {courses.map((cs) => (
                <tr key={cs.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6 font-bold text-slate-900 max-w-xs truncate">
                    {cs.title}
                  </td>
                  <td className="py-4 px-6">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {cs.category}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-slate-600">
                    <div>{cs.lessonsCount} lessons</div>
                    <div className="text-[10px] text-slate-400">{cs.duration}</div>
                  </td>
                  <td className="py-4 px-6 font-black text-slate-900">₹{cs.price}</td>
                  <td className="py-4 px-6 text-slate-600">{cs.studentsCount} enrolled</td>
                  <td className="py-4 px-6">
                    <button
                      onClick={() => toggleActive(cs.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        cs.active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {cs.active ? "Published" : "Draft"}
                    </button>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/courses/${cs.slug}`}
                        target="_blank"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="View Public Page"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => alert(`Edit lessons for ${cs.title}`)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="Edit Lessons"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
