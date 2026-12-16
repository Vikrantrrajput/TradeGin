"use client";

import { useState, useEffect, useCallback } from "react";
import {
  GraduationCap,
  Plus,
  Trash2,
  Edit2,
  Eye,
  Clock,
  Video,
  X,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  PlayCircle,
  FileText,
  Layers,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { AdminMediaUploader } from "@/components/admin/AdminMediaUploader";

interface CourseLessonItem {
  id: string;
  title: string;
  videoUrl: string;
  videoKey?: string | null;
  videoAssetId?: string | null;
  videoFileName?: string | null;
  videoSizeBytes?: number | null;
  duration: string;
  isFree: boolean;
  content: string;
}

interface CourseItem {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  category: string | { name: string; slug: string };
  studentsCount: number;
  lessonsCount: number;
  active: boolean;
  duration: string;
  featured?: boolean;
  thumbnail?: string | null;
  previewVideoUrl?: string | null;
  resourcesPdfUrl?: string | null;
  lessons?: CourseLessonItem[];
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  const [activeFormTab, setActiveFormTab] = useState<"details" | "media" | "lessons">("details");

  const [formData, setFormData] = useState({
    title: "",
    shortDescription: "",
    description: "",
    price: "",
    category: "Technical Analysis",
    thumbnail: "",
    thumbnailAssetId: "",
    duration: "8.5 hrs",
    featured: false,
    previewVideoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
    resourcesPdfUrl: "",
    lessons: [
      {
        id: "l-1",
        title: "1. Market Structure & Auction Theory Foundations",
        videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
        videoKey: "",
        videoAssetId: "",
        videoFileName: "",
        videoSizeBytes: null,
        duration: "18:45",
        isFree: true,
        content: "Understanding buyers vs sellers interaction and the Point of Control (POC).",
      },
    ] as CourseLessonItem[],
  });

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/courses");
      const data = await res.json();
      if (data.success && Array.isArray(data.courses)) {
        setCourses(data.courses);
      }
    } catch (err) {
      console.error("Failed to fetch courses:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/categories");
      const data = await res.json();
      if (data.success && Array.isArray(data.categories)) {
        const catNames = data.categories.map((c: any) => c.name);
        if (catNames.length > 0) {
          setCategories(catNames);
          if (!formData.category && catNames[0]) {
            setFormData((prev) => ({ ...prev, category: catNames[0] }));
          }
        }
      }
    } catch {
      setCategories([
        "Technical Analysis",
        "Options Trading",
        "Price Action",
        "Order Flow",
        "Swing Trading",
      ]);
    }
  }, [formData.category]);

  useEffect(() => {
    fetchCourses();
    fetchCategories();
  }, [fetchCourses, fetchCategories]);

  const toggleActive = async (cs: CourseItem) => {
    try {
      const res = await fetch("/api/admin/courses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cs.id, active: !cs.active }),
      });
      if (res.ok) {
        setCourses((prev) =>
          prev.map((c) => (c.id === cs.id ? { ...c, active: !c.active } : c))
        );
      }
    } catch {
      alert("Failed to update course status");
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete course "${title}"?`)) return;

    try {
      const res = await fetch(`/api/admin/courses?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        if (data.unreleased) {
          alert(data.message);
        }
        fetchCourses();
      } else {
        alert(data.error || "Failed to delete course");
      }
    } catch {
      alert("Error deleting course");
    }
  };

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setEditingId(null);
    setFormError("");
    setFormSuccess("");
    setActiveFormTab("details");
    setFormData({
      title: "",
      shortDescription: "",
      description: "",
      price: "",
      category: categories[0] || "Technical Analysis",
      thumbnail: "",
      thumbnailAssetId: "",
      duration: "8.5 hrs",
      featured: false,
      previewVideoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
      resourcesPdfUrl: "",
      lessons: [
        {
          id: "l-1",
          title: "1. Market Structure & Foundations",
          videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
          videoKey: "",
          videoAssetId: "",
          videoFileName: "",
          videoSizeBytes: null,
          duration: "18:45",
          isFree: true,
          content: "Overview of auction market theory and order flow.",
        },
      ],
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (cs: CourseItem) => {
    setIsEditing(true);
    setEditingId(cs.id);
    setFormError("");
    setFormSuccess("");
    setActiveFormTab("details");
    const catName = typeof cs.category === "object" && cs.category ? cs.category.name : String(cs.category || "Technical Analysis");
    setFormData({
      title: cs.title,
      shortDescription: cs.shortDescription || "",
      description: cs.description || "",
      price: String(cs.price),
      category: catName,
      thumbnail: cs.thumbnail || "",
      thumbnailAssetId: "",
      duration: cs.duration || "8.5 hrs",
      featured: cs.featured || false,
      previewVideoUrl: cs.previewVideoUrl || "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
      resourcesPdfUrl: cs.resourcesPdfUrl || "",
      lessons: cs.lessons && cs.lessons.length > 0
        ? cs.lessons.map((l) => ({
            ...l,
            videoUrl: l.videoUrl || "",
            videoKey: l.videoKey || "",
            videoAssetId: "",
            videoFileName: l.videoFileName || "",
            videoSizeBytes: l.videoSizeBytes ?? null,
            content: l.content || "",
          }))
        : [
            {
              id: "l-1",
              title: "1. Foundations of Technical Analysis",
              videoUrl: cs.previewVideoUrl || "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
              videoKey: "",
              videoAssetId: "",
              videoFileName: "",
              videoSizeBytes: null,
              duration: "20:00",
              isFree: true,
              content: "Core curriculum concepts and risk guidelines.",
            },
          ],
    });
    setIsModalOpen(true);
  };

  const handleAddLesson = () => {
    const nextOrder = formData.lessons.length + 1;
    setFormData({
      ...formData,
      lessons: [
        ...formData.lessons,
        {
          id: `l-${Date.now()}`,
          title: `${nextOrder}. `,
          videoUrl: formData.previewVideoUrl || "",
          videoKey: "",
          videoAssetId: "",
          videoFileName: "",
          videoSizeBytes: null,
          duration: "20:00",
          isFree: false,
          content: "",
        },
      ],
    });
  };

  const handleRemoveLesson = (id: string) => {
    if (formData.lessons.length <= 1) return;
    setFormData({
      ...formData,
      lessons: formData.lessons.filter((l) => l.id !== id),
    });
  };

  const handleLessonChange = (
    id: string,
    field: keyof CourseLessonItem,
    value: string | boolean
  ) => {
    setFormData({
      ...formData,
      lessons: formData.lessons.map((l) => (l.id === id ? { ...l, [field]: value } : l)),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");

    if (!formData.title.trim() || formData.title.length < 3) {
      setFormError("Course title must be at least 3 characters");
      setActiveFormTab("details");
      return;
    }
    if (!formData.shortDescription.trim() || formData.shortDescription.length < 10) {
      setFormError("Short description must be at least 10 characters");
      setActiveFormTab("details");
      return;
    }
    const priceNum = parseFloat(formData.price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setFormError("Please enter a valid positive price (₹)");
      setActiveFormTab("details");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: any = {
        title: formData.title.trim(),
        shortDescription: formData.shortDescription.trim(),
        description: formData.description.trim() || formData.shortDescription.trim(),
        price: priceNum,
        category: formData.category,
        thumbnail: formData.thumbnail.trim() || null,
        thumbnailAssetId: formData.thumbnailAssetId || null,
        previewVideoUrl: formData.previewVideoUrl.trim() || null,
        resourcesPdfUrl: formData.resourcesPdfUrl.trim() || null,
        featured: formData.featured,
        lessonsCount: formData.lessons.length,
        duration: formData.duration.trim() || "8.0 hrs",
        lessons: formData.lessons.map((l) => ({
          title: l.title.trim(),
          videoUrl: l.videoUrl.trim() || null,
          videoKey: l.videoKey || null,
          videoAssetId: l.videoAssetId || null,
          videoFileName: l.videoFileName || null,
          duration: l.duration.trim() || "15:00",
          isFree: l.isFree,
          content: l.content.trim() || "",
        })),
      };

      if (isEditing && editingId) {
        payload.id = editingId;
        const res = await fetch("/api/admin/courses", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFormSuccess("Course updated successfully!");
          setTimeout(() => {
            setIsModalOpen(false);
            setFormSuccess("");
            fetchCourses();
          }, 1000);
        } else {
          setFormError(data.error || "Failed to update course");
        }
      } else {
        const res = await fetch("/api/admin/courses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFormSuccess("Video course successfully published!");
          setTimeout(() => {
            setIsModalOpen(false);
            setFormSuccess("");
            fetchCourses();
          }, 1000);
        } else {
          setFormError(data.error || "Failed to create course");
        }
      }
    } catch {
      setFormError("Network communication error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-1">
            <GraduationCap className="w-4 h-4 text-indigo-600" />
            <span>Masterclass Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Video Courses Management
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Publish video masterclasses, manage stream links, curriculum lessons, and course resources.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchCourses}
            className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            title="Refresh courses"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Course</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">Course Title</th>
                <th className="py-4 px-6">Category</th>
                <th className="py-4 px-6">Curriculum</th>
                <th className="py-4 px-6">Media & Video</th>
                <th className="py-4 px-6">Price</th>
                <th className="py-4 px-6">Students</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading video courses...</span>
                  </td>
                </tr>
              ) : courses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <GraduationCap className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold">No courses published yet.</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;Add New Course&rdquo; to publish your first video masterclass curriculum.
                    </p>
                  </td>
                </tr>
              ) : (
                courses.map((cs) => {
                  const catName =
                    typeof cs.category === "object" && cs.category
                      ? cs.category.name
                      : String(cs.category || "Technical Analysis");
                  return (
                    <tr key={cs.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-6 font-bold text-slate-900 max-w-xs truncate">
                        {cs.title}
                      </td>
                      <td className="py-4 px-6">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {catName}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-600">
                        <div className="font-bold text-slate-800">{cs.lessonsCount} lessons</div>
                        <div className="text-[11px] text-slate-400">{cs.duration}</div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-200">
                            <Video className="w-3 h-3" /> Video Ready
                          </span>
                          {cs.resourcesPdfUrl && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                              <FileText className="w-3 h-3" /> PDF Res
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6 font-black text-slate-900">₹{cs.price}</td>
                      <td className="py-4 px-6 text-slate-600">{cs.studentsCount || 0} enrolled</td>
                      <td className="py-4 px-6">
                        <button
                          onClick={() => toggleActive(cs)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                            cs.active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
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
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            title="Preview Public Page"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() => handleOpenEditModal(cs)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            title="Edit Course"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(cs.id, cs.title)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete Course"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Course Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {isEditing ? "Edit Video Course" : "Add New Video Course"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Set up curriculum video lessons, stream URLs, and course resources
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tab Selector */}
            <div className="flex border-b border-slate-100 px-3 sm:px-6 bg-slate-50/30 overflow-x-auto whitespace-nowrap">
              <button
                type="button"
                onClick={() => setActiveFormTab("details")}
                className={`py-3 px-3 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 sm:gap-2 shrink-0 ${
                  activeFormTab === "details"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>1. Overview</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("media")}
                className={`py-3 px-3 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 sm:gap-2 shrink-0 ${
                  activeFormTab === "media"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>2. Video & Media</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("lessons")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
                  activeFormTab === "lessons"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>3. Video Lessons ({formData.lessons.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{formSuccess}</span>
                </div>
              )}

              {/* TAB 1: OVERVIEW */}
              {activeFormTab === "details" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Course Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Complete Stock Market & Price Action Masterclass"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="e.g. 2499"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Category
                      </label>
                      <select
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Short Description *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="Actionable summary of strategies, setups, and skills taught..."
                      value={formData.shortDescription}
                      onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Comprehensive Syllabus & Curriculum Breakdown
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Modules breakdown, live market sessions, backtesting frameworks..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                    />
                  </div>

                  <AdminMediaUploader
                    purpose="COURSE_THUMBNAIL"
                    label="Course Thumbnail"
                    accept="image/jpeg,image/png,image/webp"
                    maxSizeMb={5}
                    productId={editingId}
                    currentValue={formData.thumbnail}
                    urlPlaceholder="https://images.unsplash.com/photo-..."
                    helperText="JPEG, PNG, or WebP up to 5 MB."
                    accentColor="indigo"
                    onUploaded={(meta) =>
                      setFormData((prev) => ({
                        ...prev,
                        thumbnail: meta.publicUrl || meta.objectKey || "",
                        thumbnailAssetId: meta.assetId || "",
                      }))
                    }
                    onUrlChange={(url) =>
                      setFormData((prev) => ({ ...prev, thumbnail: url, thumbnailAssetId: "" }))
                    }
                    onClear={() =>
                      setFormData((prev) => ({ ...prev, thumbnail: "", thumbnailAssetId: "" }))
                    }
                  />

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="featured-course"
                      checked={formData.featured}
                      onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                    />
                    <label htmlFor="featured-course" className="text-xs text-slate-700 font-semibold cursor-pointer">
                      Feature this Course on Homepage & Top Banner
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: MEDIA & ASSETS */}
              {activeFormTab === "media" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-900 flex items-start gap-3">
                    <Video className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block mb-0.5">Course Video & Downloadable Assets</span>
                      Set up your promotional trailer video embed and downloadable cheatsheets or strategy PDFs.
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Course Preview / Trailer Video URL *
                    </label>
                    <input
                      type="url"
                      placeholder="https://www.youtube-nocookie.com/embed/kY1yq9UaD0I"
                      value={formData.previewVideoUrl}
                      onChange={(e) => setFormData({ ...formData, previewVideoUrl: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      YouTube embed URL, Vimeo link, or MP4 stream for public preview.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Total Course Duration
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 10.5 hrs"
                        value={formData.duration}
                        onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Downloadable Resources / PDF Cheatsheet URL
                      </label>
                      <input
                        type="url"
                        placeholder="https://.../strategy-cheatsheet.pdf"
                        value={formData.resourcesPdfUrl}
                        onChange={(e) => setFormData({ ...formData, resourcesPdfUrl: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: LESSONS & CURRICULUM */}
              {activeFormTab === "lessons" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                        Curriculum Video Lessons
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Add video lessons with stream links, durations, and free previews.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddLesson}
                      className="px-3 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Lesson</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.lessons.map((ls, idx) => (
                      <div
                        key={ls.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            placeholder={`Lesson ${idx + 1} Title`}
                            value={ls.title}
                            onChange={(e) => handleLessonChange(ls.id, "title", e.target.value)}
                            className="flex-1 px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          {formData.lessons.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLesson(ls.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                              title="Delete Lesson"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          <AdminMediaUploader
                            purpose="COURSE_VIDEO"
                            label={`Lesson ${idx + 1} Video`}
                            accept="video/mp4,video/webm,video/quicktime"
                            maxSizeMb={500}
                            productId={editingId}
                            currentValue={ls.videoKey || ls.videoUrl}
                            currentFileName={ls.videoFileName}
                            currentSizeBytes={ls.videoSizeBytes}
                            urlPlaceholder="Video URL (YouTube embed or Vimeo)"
                            helperText="Private MP4/WebM/MOV up to 500 MB (streamed only to enrolled students via short-lived signed URL)."
                            accentColor="indigo"
                            onUploaded={(meta) =>
                              setFormData((prev) => ({
                                ...prev,
                                lessons: prev.lessons.map((item) =>
                                  item.id === ls.id
                                    ? {
                                        ...item,
                                        videoKey: meta.objectKey || "",
                                        videoAssetId: meta.assetId || "",
                                        videoFileName: meta.fileName || "",
                                        videoSizeBytes: meta.sizeBytes ?? null,
                                        videoUrl: "",
                                      }
                                    : item
                                ),
                              }))
                            }
                            onUrlChange={(url) =>
                              setFormData((prev) => ({
                                ...prev,
                                lessons: prev.lessons.map((item) =>
                                  item.id === ls.id
                                    ? {
                                        ...item,
                                        videoUrl: url,
                                        videoKey: "",
                                        videoAssetId: "",
                                        videoFileName: "",
                                        videoSizeBytes: null,
                                      }
                                    : item
                                ),
                              }))
                            }
                            onClear={() =>
                              setFormData((prev) => ({
                                ...prev,
                                lessons: prev.lessons.map((item) =>
                                  item.id === ls.id
                                    ? {
                                        ...item,
                                        videoUrl: "",
                                        videoKey: "",
                                        videoAssetId: "",
                                        videoFileName: "",
                                        videoSizeBytes: null,
                                      }
                                    : item
                                ),
                              }))
                            }
                          />
                          <div>
                            <input
                              type="text"
                              placeholder="Duration (e.g. 22:30)"
                              value={ls.duration}
                              onChange={(e) => handleLessonChange(ls.id, "duration", e.target.value)}
                              className="w-full sm:w-48 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Study notes or key takeaway..."
                            value={ls.content}
                            onChange={(e) => handleLessonChange(ls.id, "content", e.target.value)}
                            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />

                          <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shrink-0">
                            <input
                              type="checkbox"
                              checked={ls.isFree}
                              onChange={(e) => handleLessonChange(ls.id, "isFree", e.target.checked)}
                              className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Free Preview</span>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Modal Footer Controls */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {activeFormTab !== "details" && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveFormTab(activeFormTab === "lessons" ? "media" : "details")
                      }
                      className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
                    >
                      Back
                    </button>
                  )}
                  {activeFormTab !== "lessons" && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveFormTab(activeFormTab === "details" ? "media" : "lessons")
                      }
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                    >
                      Next Step →
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving Course...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isEditing ? "Save Changes" : "Publish Course"}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
