"use client";

import { useState, useEffect, useCallback } from "react";
import {
  BookOpen,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  Loader2,
  Sparkles,
  FileText,
  Layers,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { AdminMediaUploader } from "@/components/admin/AdminMediaUploader";
import { calculateProductPricing, formatInr } from "@/lib/pricing";

interface EbookChapterItem {
  id: string;
  title: string;
  content: string;
  order: number;
}

interface EbookItem {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  category: string | { name: string; slug: string };
  salesCount: number;
  active: boolean;
  featured: boolean;
  coverImage?: string | null;
  pdfUrl?: string | null;
  fileKey?: string | null;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  pages?: number;
  chaptersCount?: number;
  whatYouWillLearn?: string[];
  chapters?: EbookChapterItem[];
}

interface BundledPdfOption {
  id: string;
  fileKey: string;
  label: string;
  fileName: string;
  description: string;
  sizeBytes: number | null;
  maxBytes: number;
  available: boolean;
}

export default function AdminEbooksPage() {
  const [ebooks, setEbooks] = useState<EbookItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [bundledPdfs, setBundledPdfs] = useState<BundledPdfOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  const [activeFormTab, setActiveFormTab] = useState<"details" | "pdf" | "chapters">("details");

  const [formData, setFormData] = useState({
    title: "",
    shortDescription: "",
    description: "",
    price: "",
    category: "Price Action",
    coverImage: "",
    coverAssetId: "",
    featured: false,
    whatYouWillLearn: "",
    pdfSourceType: "file" as "file" | "url",
    pdfUrl: "",
    pdfAssetId: "",
    pdfFileName: "",
    pdfSizeBytes: null as number | null,
    pages: "150",
    chapters: [
      {
        id: "ch-1",
        title: "Chapter 1: Foundations of Market Structure & Trend",
        content: "Understanding price action dynamics, auction market theory, and high-probability setups.",
        order: 1,
      },
    ] as EbookChapterItem[],
  });

  const fetchEbooks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ebooks");
      const data = await res.json();
      if (data.success && Array.isArray(data.ebooks)) {
        setEbooks(data.ebooks);
      }
    } catch (err) {
      console.error("Failed to fetch ebooks:", err);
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
        "Price Action",
        "Options Trading",
        "Technical Analysis",
        "Swing Trading",
        "Psychology",
        "Order Flow",
      ]);
    }
  }, [formData.category]);

  const fetchBundledPdfs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/media/bundled", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.files)) {
        setBundledPdfs(data.files);
      }
    } catch {
      // Optional registry fetch; preserve manual/R2 workflows if offline
    }
  }, []);

  useEffect(() => {
    fetchEbooks();
    fetchCategories();
    fetchBundledPdfs();
  }, [fetchEbooks, fetchCategories, fetchBundledPdfs]);

  const toggleActive = async (eb: EbookItem) => {
    try {
      const res = await fetch("/api/admin/ebooks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: eb.id, active: !eb.active }),
      });
      if (res.ok) {
        setEbooks((prev) =>
          prev.map((e) => (e.id === eb.id ? { ...e, active: !e.active } : e))
        );
      }
    } catch {
      alert("Failed to update eBook status");
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete eBook "${title}"?`)) return;

    try {
      const res = await fetch(`/api/admin/ebooks?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        if (data.unreleased) {
          alert(data.message);
        }
        fetchEbooks();
      } else {
        alert(data.error || "Failed to delete eBook");
      }
    } catch {
      alert("Error deleting eBook");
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
      category: categories[0] || "Price Action",
      coverImage: "",
      coverAssetId: "",
      featured: false,
      whatYouWillLearn: "",
      pdfSourceType: "file",
      pdfUrl: "",
      pdfAssetId: "",
      pdfFileName: "",
      pdfSizeBytes: null,
      pages: "150",
      chapters: [],
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (eb: EbookItem) => {
    setIsEditing(true);
    setEditingId(eb.id);
    setFormError("");
    setFormSuccess("");
    setActiveFormTab("details");
    const catName =
      typeof eb.category === "object" && eb.category
        ? eb.category.name
        : String(eb.category || "Price Action");
    setFormData({
      title: eb.title,
      shortDescription: eb.shortDescription || "",
      description: eb.description || "",
      price: String(eb.price),
      category: catName,
      coverImage: eb.coverImage || "",
      coverAssetId: "",
      featured: eb.featured || false,
      whatYouWillLearn: Array.isArray(eb.whatYouWillLearn)
        ? eb.whatYouWillLearn.join("\n")
        : "",
      pdfSourceType: "file",
      pdfUrl: eb.fileKey || eb.pdfUrl || "",
      pdfAssetId: "",
      pdfFileName: eb.fileName || "",
      pdfSizeBytes: eb.fileSizeBytes ?? null,
      pages: String(eb.pages || 150),
      chapters: Array.isArray(eb.chapters) ? eb.chapters : [],
    });
    setIsModalOpen(true);
  };

  const handleAddChapter = () => {
    const nextOrder = formData.chapters.length + 1;
    setFormData({
      ...formData,
      chapters: [
        ...formData.chapters,
        {
          id: `ch-${Date.now()}`,
          title: `Chapter ${nextOrder}: `,
          content: "",
          order: nextOrder,
        },
      ],
    });
  };

  const handleRemoveChapter = (id: string) => {
    setFormData({
      ...formData,
      chapters: formData.chapters.filter((ch) => ch.id !== id),
    });
  };

  const handleChapterChange = (
    id: string,
    field: keyof EbookChapterItem,
    value: string | number
  ) => {
    setFormData({
      ...formData,
      chapters: formData.chapters.map((ch) => (ch.id === id ? { ...ch, [field]: value } : ch)),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");

    if (!formData.title.trim() || formData.title.length < 3) {
      setFormError("eBook title must be at least 3 characters");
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

    const pagesNum = parseInt(formData.pages, 10) || 120;
    const learnArray = formData.whatYouWillLearn
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSubmitting(true);

    try {
      const payload: any = {
        title: formData.title.trim(),
        shortDescription: formData.shortDescription.trim(),
        description: formData.description.trim() || formData.shortDescription.trim(),
        price: priceNum,
        category: formData.category,
        coverImage: formData.coverImage.trim() || null,
        coverAssetId: formData.coverAssetId || null,
        pdfUrl: formData.pdfUrl.trim() || null,
        fileKey: formData.pdfUrl.trim() || null,
        pdfAssetId: formData.pdfAssetId || null,
        fileName: formData.pdfFileName || null,
        pages: pagesNum,
        featured: formData.featured,
        whatYouWillLearn:
          learnArray.length > 0
            ? learnArray
            : ["Market structure foundations", "Risk control & position management"],
        chapters: formData.chapters.map((ch, idx) => ({
          title: ch.title.trim(),
          content: ch.content.trim() || "",
          order: idx + 1,
        })),
      };

      if (isEditing && editingId) {
        payload.id = editingId;
        const res = await fetch("/api/admin/ebooks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFormSuccess("eBook updated successfully!");
          setTimeout(() => {
            setIsModalOpen(false);
            setFormSuccess("");
            fetchEbooks();
          }, 1000);
        } else {
          setFormError(data.error || "Failed to update eBook");
        }
      } else {
        const res = await fetch("/api/admin/ebooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFormSuccess("Trading eBook successfully published!");
          setTimeout(() => {
            setIsModalOpen(false);
            setFormSuccess("");
            fetchEbooks();
          }, 1000);
        } else {
          setFormError(data.error || "Failed to create eBook");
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
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Digital Publications</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            eBooks Management
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Upload PDF trading guides, configure web reader chapters, set pricing, and manage access.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchEbooks}
            className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            title="Refresh eBooks"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New eBook</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">eBook Title</th>
                <th className="py-4 px-6">Category</th>
                <th className="py-4 px-6">Volume</th>
                <th className="py-4 px-6">Price</th>
                <th className="py-4 px-6">Sales</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                    <span>Loading eBooks...</span>
                  </td>
                </tr>
              ) : ebooks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold">No eBooks published yet.</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;Add New eBook&rdquo; to publish your first digital trading guide.
                    </p>
                  </td>
                </tr>
              ) : (
                ebooks.map((eb) => {
                  const catName =
                    typeof eb.category === "object" && eb.category
                      ? eb.category.name
                      : String(eb.category || "Price Action");
                  return (
                    <tr key={eb.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-6 font-bold text-slate-900 max-w-xs truncate">
                        {eb.title}
                      </td>
                      <td className="py-4 px-6">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {catName}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-600">
                        <div className="font-bold text-slate-800">{eb.pages || 120} pages</div>
                        <div className="text-[11px] text-slate-400">PDF & Web Reader</div>
                      </td>
                      <td className="py-4 px-6 font-black text-slate-900">₹{eb.price}</td>
                      <td className="py-4 px-6 text-slate-600">{eb.salesCount || 0} sold</td>
                      <td className="py-4 px-6">
                        <button
                          onClick={() => toggleActive(eb)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                            eb.active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                          }`}
                        >
                          {eb.active ? "Published" : "Draft"}
                        </button>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/ebooks/${eb.slug}`}
                            target="_blank"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            title="Preview Public Page"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() => handleOpenEditModal(eb)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="Edit eBook"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(eb.id, eb.title)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete eBook"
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

      {/* Add / Edit eBook Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {isEditing ? "Edit Trading eBook" : "Add New Trading eBook"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configure cover image, downloadable PDF source, and interactive web chapters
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
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>1. Overview</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("pdf")}
                className={`py-3 px-3 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 sm:gap-2 shrink-0 ${
                  activeFormTab === "pdf"
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>2. PDF Source</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("chapters")}
                className={`py-3 px-3 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 sm:gap-2 shrink-0 ${
                  activeFormTab === "chapters"
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>3. Web Chapters ({formData.chapters.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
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
                      eBook Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mastering Price Action Trading in Indian Markets"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Original Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        step="0.01"
                        placeholder="e.g. 1499"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                      {(() => {
                        const p = calculateProductPricing(Number(formData.price || 0), "EBOOK");
                        return p.originalPricePaise > 0 ? (
                          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                            Entered price is Original Price ({formatInr(p.originalPriceInr)}). Customer Selling Price after 10% OFF:{" "}
                            <strong className="text-slate-900">{formatInr(p.sellingPriceInr)}</strong>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Entered price is the original price; customers automatically get 10% OFF.
                          </p>
                        );
                      })()}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Category
                      </label>
                      <select
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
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
                      placeholder="Concise overview of setups, indicators, or edge revealed..."
                      value={formData.shortDescription}
                      onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Detailed Book Description
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Comprehensive overview of chapters, author credentials, backtested results..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <AdminMediaUploader
                    purpose="EBOOK_COVER"
                    label="Cover Image"
                    accept="image/jpeg,image/png,image/webp"
                    maxSizeMb={2}
                    productId={editingId}
                    currentValue={formData.coverImage}
                    urlPlaceholder="https://images.unsplash.com/photo-..."
                    helperText="JPEG, PNG, or WebP up to 2 MB (optimized & stored persistently in DB)."
                    accentColor="emerald"
                    onUploaded={(meta) =>
                      setFormData((prev) => ({
                        ...prev,
                        coverImage: meta.publicUrl || meta.objectKey || "",
                        coverAssetId: meta.assetId || "",
                      }))
                    }
                    onUrlChange={(url) =>
                      setFormData((prev) => ({ ...prev, coverImage: url, coverAssetId: "" }))
                    }
                    onClear={() =>
                      setFormData((prev) => ({ ...prev, coverImage: "", coverAssetId: "" }))
                    }
                  />

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      What Readers Will Learn (one takeaway per line)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Identify high-probability breakout patterns&#10;Manage position size based on average true range"
                      value={formData.whatYouWillLearn}
                      onChange={(e) => setFormData({ ...formData, whatYouWillLearn: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none font-sans"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="featured-ebook"
                      checked={formData.featured}
                      onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                    />
                    <label htmlFor="featured-ebook" className="text-xs text-slate-700 font-semibold cursor-pointer">
                      Feature this eBook on Homepage & Showcase
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: PDF SOURCE */}
              {activeFormTab === "pdf" && (
                <div className="space-y-4">
                  {/* Option 1: Direct PDF Upload From Device */}
                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>1. Upload PDF from Device</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        PRIVATE STORAGE (MAX 3 MB)
                      </span>
                    </div>

                    <AdminMediaUploader
                      purpose="EBOOK_PDF"
                      label="eBook PDF Document"
                      accept="application/pdf,.pdf"
                      maxSizeMb={3}
                      productId={editingId}
                      currentValue={formData.pdfUrl.startsWith("bundled:") ? "" : formData.pdfUrl}
                      currentFileName={formData.pdfUrl.startsWith("bundled:") ? "" : formData.pdfFileName}
                      currentSizeBytes={formData.pdfUrl.startsWith("bundled:") ? null : formData.pdfSizeBytes}
                      helperText="Upload directly from mobile phone or computer. PDFs stay private and render inside the watermarked customer reader."
                      accentColor="emerald"
                      onUploaded={(meta) =>
                        setFormData((prev) => ({
                          ...prev,
                          pdfUrl: meta.objectKey || "",
                          pdfAssetId: meta.assetId || "",
                          pdfFileName: meta.fileName || "",
                          pdfSizeBytes: meta.sizeBytes ?? null,
                        }))
                      }
                      onClear={() =>
                        setFormData((prev) => ({
                          ...prev,
                          pdfUrl: "",
                          pdfAssetId: "",
                          pdfFileName: "",
                          pdfSizeBytes: null,
                        }))
                      }
                    />
                  </div>

                  {/* Option 2: Assign Existing Registered Bundled PDF */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                        2. Assign Existing Registered Bundled PDF
                      </label>
                      {formData.pdfUrl.startsWith("bundled:") && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Bundled Assigned
                        </span>
                      )}
                    </div>

                    <select
                      aria-label="Assign Registered Bundled PDF"
                      value={formData.pdfUrl.startsWith("bundled:") ? formData.pdfUrl : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          if (formData.pdfUrl.startsWith("bundled:")) {
                            setFormData((prev) => ({
                              ...prev,
                              pdfUrl: "",
                              pdfAssetId: "",
                              pdfFileName: "",
                              pdfSizeBytes: null,
                            }));
                          }
                          return;
                        }
                        const picked = bundledPdfs.find((b) => b.fileKey === val);
                        setFormData((prev) => ({
                          ...prev,
                          pdfUrl: val,
                          pdfAssetId: "",
                          pdfFileName: picked?.fileName || "",
                          pdfSizeBytes: picked?.sizeBytes ?? null,
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                    >
                      <option value="">-- Select a registered bundled PDF (optional) --</option>
                      {bundledPdfs.map((item) => (
                        <option key={item.id} value={item.fileKey} disabled={!item.available}>
                          {item.label}
                          {item.sizeBytes ? ` (${(item.sizeBytes / 1024).toFixed(1)} KB)` : " (Missing)"}
                        </option>
                      ))}
                    </select>

                    {formData.pdfUrl.startsWith("bundled:") && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                        <span>
                          Assigned file: <strong className="text-slate-900">{formData.pdfFileName || formData.pdfUrl.replace("bundled:", "")}</strong>
                        </span>
                        <div className="flex items-center gap-3">
                          <a
                            href={`/api/admin/media/bundled?preview=${encodeURIComponent(formData.pdfUrl.replace("bundled:", ""))}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" /> Preview PDF
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                pdfUrl: "",
                                pdfAssetId: "",
                                pdfFileName: "",
                                pdfSizeBytes: null,
                              }))
                            }
                            className="font-bold text-rose-600 hover:underline"
                          >
                            Unassign
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500">
                      Existing bundled PDFs in <code className="text-slate-700">private-assets/pdfs/</code> remain fully supported.
                    </p>
                  </div>

                  {/* Secondary Optional External URL Fallback */}
                  <details className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <summary className="cursor-pointer text-xs font-bold text-slate-700 select-none">
                      Optional Legacy Fallback: External PDF URL
                    </summary>
                    <div className="mt-3 space-y-2">
                      <input
                        type="url"
                        placeholder="https://.../price-action-guide.pdf"
                        value={formData.pdfUrl && /^https?:\/\//i.test(formData.pdfUrl) ? formData.pdfUrl : ""}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            pdfUrl: e.target.value,
                            pdfAssetId: "",
                            pdfFileName: "",
                            pdfSizeBytes: null,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </details>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Total Book Page Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="e.g. 184"
                      value={formData.pages}
                      onChange={(e) => setFormData({ ...formData, pages: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: CHAPTERS */}
              {activeFormTab === "chapters" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                        Interactive Web Reader Chapters
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Add text chapters that customers can read directly in their dashboard library reader.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddChapter}
                      className="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Chapter</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.chapters.length === 0 && (
                      <div className="p-4 rounded-2xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                        No web chapters added — customers will read the assigned PDF in the Protected PDF Reader (optional chapters can be added anytime).
                      </div>
                    )}
                    {formData.chapters.map((ch, idx) => (
                      <div
                        key={ch.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            placeholder={`Chapter ${idx + 1} Title`}
                            value={ch.title}
                            onChange={(e) => handleChapterChange(ch.id, "title", e.target.value)}
                            className="flex-1 px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveChapter(ch.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                            title="Delete Chapter"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div>
                          <textarea
                            rows={3}
                            placeholder="Chapter content and educational material..."
                            value={ch.content}
                            onChange={(e) => handleChapterChange(ch.id, "content", e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-sans resize-none"
                          />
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
                        setActiveFormTab(activeFormTab === "chapters" ? "pdf" : "details")
                      }
                      className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
                    >
                      Back
                    </button>
                  )}
                  {activeFormTab !== "chapters" && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveFormTab(activeFormTab === "details" ? "pdf" : "chapters")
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
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving eBook...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isEditing ? "Save Changes" : "Publish eBook"}</span>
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
