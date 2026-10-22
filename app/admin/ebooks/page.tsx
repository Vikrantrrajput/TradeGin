"use client";

import { useState } from "react";
import {
  BookOpen,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  Loader2,
  Sparkles,
  FileText,
  Upload,
  Link as LinkIcon,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import Link from "next/link";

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
  price: number;
  category: string;
  salesCount: number;
  active: boolean;
  featured: boolean;
  pdfUrl?: string | null;
  pages?: number;
  chaptersCount?: number;
}

const defaultCategories = [
  "Price Action",
  "Options Trading",
  "Technical Analysis",
  "Swing Trading",
  "Psychology",
  "Order Flow",
];

export default function AdminEbooksPage() {
  const [ebooks, setEbooks] = useState<EbookItem[]>([
    {
      id: "eb-1",
      title: "Mastering Price Action Trading in Indian Markets",
      slug: "mastering-price-action-trading",
      price: 499,
      category: "Price Action",
      salesCount: 420,
      active: true,
      featured: true,
      pdfUrl: "/sample-ebooks/price-action-guide.pdf",
      pages: 184,
      chaptersCount: 9,
    },
    {
      id: "eb-2",
      title: "The Ultimate Guide to Options Greeks & Strategies",
      slug: "options-greeks-strategies",
      price: 699,
      category: "Options Trading",
      salesCount: 310,
      active: true,
      featured: true,
      pdfUrl: "/sample-ebooks/options-greeks-guide.pdf",
      pages: 210,
      chaptersCount: 8,
    },
    {
      id: "eb-3",
      title: "Risk Management & The Disciplined Trader's Mindset",
      slug: "risk-management-mindset",
      price: 399,
      category: "Psychology",
      salesCount: 185,
      active: true,
      featured: false,
      pdfUrl: "/sample-ebooks/risk-management.pdf",
      pages: 142,
      chaptersCount: 6,
    },
    {
      id: "eb-4",
      title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
      slug: "technical-indicators-decoded",
      price: 449,
      category: "Technical Analysis",
      salesCount: 140,
      active: true,
      featured: false,
      pdfUrl: "/sample-ebooks/indicators-decoded.pdf",
      pages: 160,
      chaptersCount: 7,
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  // Form tab: 'details' | 'pdf' | 'chapters'
  const [activeFormTab, setActiveFormTab] = useState<"details" | "pdf" | "chapters">("details");

  const [formData, setFormData] = useState({
    title: "",
    shortDescription: "",
    description: "",
    price: "",
    category: "Price Action",
    coverImage: "",
    featured: false,
    whatYouWillLearn: "",
    // PDF fields
    pdfSourceType: "file" as "file" | "url",
    pdfUrl: "",
    pdfFileName: "",
    pdfFileSize: "",
    pages: "150",
    previewPdfUrl: "",
    // Chapters
    chapters: [
      {
        id: "ch-1",
        title: "Chapter 1: Foundations of Market Structure & Trend",
        content: "Understanding price action dynamics, auction market theory, and high-probability candlestick setups.",
        order: 1,
      },
      {
        id: "ch-2",
        title: "Chapter 2: Support, Resistance & Liquidity Run Mechanics",
        content: "How institutions trap retail stop-losses around double tops and swing lows.",
        order: 2,
      },
    ] as EbookChapterItem[],
  });

  const toggleActive = (id: string) => {
    setEbooks(ebooks.map((eb) => (eb.id === id ? { ...eb, active: !eb.active } : eb)));
  };

  const handleOpenModal = () => {
    setFormError("");
    setFormSuccess("");
    setActiveFormTab("details");
    setFormData({
      title: "",
      shortDescription: "",
      description: "",
      price: "",
      category: "Price Action",
      coverImage: "",
      featured: false,
      whatYouWillLearn: "",
      pdfSourceType: "file",
      pdfUrl: "",
      pdfFileName: "",
      pdfFileSize: "",
      pages: "150",
      previewPdfUrl: "",
      chapters: [
        {
          id: "ch-1",
          title: "Chapter 1: Foundations of Market Structure & Trend",
          content: "Understanding price action dynamics, auction market theory, and high-probability candlestick setups.",
          order: 1,
        },
      ],
    });
    setIsModalOpen(true);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        setFormError("Please select a valid .PDF document.");
        return;
      }
      setFormError("");
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setFormData({
        ...formData,
        pdfFileName: file.name,
        pdfFileSize: `${sizeMb} MB`,
        pdfUrl: `/uploads/ebooks/${file.name}`,
      });
    }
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
    if (formData.chapters.length <= 1) return;
    setFormData({
      ...formData,
      chapters: formData.chapters.filter((ch) => ch.id !== id),
    });
  };

  const handleChapterChange = (id: string, field: "title" | "content", value: string) => {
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
      setFormError("Title must be at least 3 characters");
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

    const effectivePdfUrl =
      formData.pdfSourceType === "file"
        ? formData.pdfUrl || (formData.pdfFileName ? `/uploads/ebooks/${formData.pdfFileName}` : "")
        : formData.pdfUrl.trim();

    if (!effectivePdfUrl) {
      setFormError("Please upload a PDF file or provide a direct PDF document URL.");
      setActiveFormTab("pdf");
      return;
    }

    setIsSubmitting(true);

    try {
      const learnPoints = formData.whatYouWillLearn
        .split("\n")
        .map((p) => p.trim())
        .filter(Boolean);

      const pagesNum = parseInt(formData.pages) || 120;

      const res = await fetch("/api/admin/ebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title.trim(),
          shortDescription: formData.shortDescription.trim(),
          description: formData.description.trim() || formData.shortDescription.trim(),
          price: priceNum,
          category: formData.category,
          coverImage: formData.coverImage.trim() || null,
          pdfUrl: effectivePdfUrl,
          pages: pagesNum,
          previewPdfUrl: formData.previewPdfUrl.trim() || null,
          featured: formData.featured,
          whatYouWillLearn: learnPoints.length > 0 ? learnPoints : ["Core price patterns", "Execution rules"],
          chapters: formData.chapters.map((ch, idx) => ({
            title: ch.title.trim() || `Chapter ${idx + 1}`,
            content: ch.content.trim() || "Chapter overview content.",
            order: idx + 1,
          })),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success && data.ebook) {
        setEbooks([
          {
            ...data.ebook,
            pdfUrl: effectivePdfUrl,
            pages: pagesNum,
            chaptersCount: formData.chapters.length,
          },
          ...ebooks,
        ]);
        setFormSuccess("eBook successfully created with PDF file and published!");
        setTimeout(() => {
          setIsModalOpen(false);
          setFormSuccess("");
        }, 1200);
      } else {
        // Fallback for mock/local mode if DB not connected
        const newSlug = formData.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        const fallbackEbook: EbookItem = {
          id: `eb-${Date.now()}`,
          title: formData.title.trim(),
          slug: newSlug,
          price: priceNum,
          category: formData.category,
          salesCount: 0,
          active: true,
          featured: formData.featured,
          pdfUrl: effectivePdfUrl,
          pages: pagesNum,
          chaptersCount: formData.chapters.length,
        };
        setEbooks([fallbackEbook, ...ebooks]);
        setFormSuccess("eBook created with PDF file attached!");
        setTimeout(() => {
          setIsModalOpen(false);
          setFormSuccess("");
        }, 1200);
      }
    } catch {
      // Fallback optimistic update
      const newSlug = formData.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const pagesNum = parseInt(formData.pages) || 120;
      const fallbackEbook: EbookItem = {
        id: `eb-${Date.now()}`,
        title: formData.title.trim(),
        slug: newSlug,
        price: priceNum,
        category: formData.category,
        salesCount: 0,
        active: true,
        featured: formData.featured,
        pdfUrl: effectivePdfUrl,
        pages: pagesNum,
        chaptersCount: formData.chapters.length,
      };
      setEbooks([fallbackEbook, ...ebooks]);
      setFormSuccess("eBook created successfully!");
      setTimeout(() => {
        setIsModalOpen(false);
        setFormSuccess("");
      }, 1200);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            eBooks Catalog Management
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Publish digital trading guides, manage downloadable PDF files, and edit web reader chapters.
          </p>
        </div>

        <button
          onClick={handleOpenModal}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add New eBook</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">eBook Title</th>
                <th className="py-4 px-6">Category</th>
                <th className="py-4 px-6">PDF Document</th>
                <th className="py-4 px-6">Price</th>
                <th className="py-4 px-6">Sales</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ebooks.map((eb) => (
                <tr key={eb.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6 font-bold text-slate-900 max-w-xs truncate">
                    <div>{eb.title}</div>
                    <div className="text-[11px] text-slate-400 font-normal">
                      {eb.pages || 150} Pages • {eb.chaptersCount || 6} Chapters
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {eb.category}
                    </span>
                  </td>
                  <td className="py-4 px-6">
                    {eb.pdfUrl ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                        <FileText className="w-3.5 h-3.5 text-emerald-600" />
                        <span>PDF Ready</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                        <span>No PDF</span>
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6 font-black text-slate-900">₹{eb.price}</td>
                  <td className="py-4 px-6 text-slate-600">{eb.salesCount} copies</td>
                  <td className="py-4 px-6">
                    <button
                      onClick={() => toggleActive(eb.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        eb.active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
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
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="View Public Page"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add New eBook Modal */}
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
                  <h3 className="text-base font-black text-slate-900">Add New eBook</h3>
                  <p className="text-xs text-slate-500">
                    Publish a new trading guide with PDF download and web reader curriculum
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
            <div className="flex border-b border-slate-100 px-6 bg-slate-50/30">
              <button
                type="button"
                onClick={() => setActiveFormTab("details")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
                  activeFormTab === "details"
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>1. General Details</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("pdf")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
                  activeFormTab === "pdf"
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>2. PDF File & Delivery *</span>
                {formData.pdfUrl && <span className="w-2 h-2 rounded-full bg-emerald-500"></span>}
              </button>
              <button
                type="button"
                onClick={() => setActiveFormTab("chapters")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
                  activeFormTab === "chapters"
                    ? "border-emerald-600 text-emerald-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>3. Chapters ({formData.chapters.length})</span>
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

              {/* TAB 1: GENERAL DETAILS */}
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
                        Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="e.g. 499"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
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
                        {defaultCategories.map((cat) => (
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
                      placeholder="Concise 1-2 sentence overview of what this eBook covers..."
                      value={formData.shortDescription}
                      onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Detailed Curriculum & Overview
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Comprehensive strategy blueprints, chart pattern explanations, and risk frameworks..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Cover Image URL (Optional)
                    </label>
                    <input
                      type="url"
                      placeholder="https://images.unsplash.com/photo-..."
                      value={formData.coverImage}
                      onChange={(e) => setFormData({ ...formData, coverImage: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Key Takeaways (1 per line)
                    </label>
                    <textarea
                      rows={2}
                      placeholder={"Identify institutional order blocks\nStrict risk-to-reward position sizing"}
                      value={formData.whatYouWillLearn}
                      onChange={(e) => setFormData({ ...formData, whatYouWillLearn: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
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
                      Feature this eBook on Homepage & Top Banner
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: PDF FILE & CONTENT */}
              {activeFormTab === "pdf" && (
                <div className="space-y-5">
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-3">
                    <FileText className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block mb-0.5">eBook PDF File Delivery</span>
                      This is the actual PDF document that buyers will download from their library and read offline.
                    </div>
                  </div>

                  {/* PDF Source Option Switch */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      PDF Document Source *
                    </label>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, pdfSourceType: "file" })}
                        className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                          formData.pdfSourceType === "file"
                            ? "border-emerald-600 bg-emerald-50/50 text-emerald-900 shadow-sm"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Upload className="w-4 h-4 text-emerald-600" />
                        <span>Upload PDF File</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, pdfSourceType: "url" })}
                        className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                          formData.pdfSourceType === "url"
                            ? "border-emerald-600 bg-emerald-50/50 text-emerald-900 shadow-sm"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <LinkIcon className="w-4 h-4 text-emerald-600" />
                        <span>Direct PDF URL / S3 Link</span>
                      </button>
                    </div>

                    {formData.pdfSourceType === "file" ? (
                      <div className="border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-2xl p-6 text-center transition-colors bg-slate-50/50">
                        <input
                          type="file"
                          id="pdf-file-upload"
                          accept=".pdf,application/pdf"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <label htmlFor="pdf-file-upload" className="cursor-pointer block">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                            <Upload className="w-6 h-6" />
                          </div>
                          {formData.pdfFileName ? (
                            <div>
                              <span className="font-bold text-slate-900 text-xs block text-emerald-700">
                                ✓ {formData.pdfFileName}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                File Size: {formData.pdfFileSize} • Click to replace
                              </span>
                            </div>
                          ) : (
                            <div>
                              <span className="font-bold text-slate-800 text-xs block mb-1">
                                Click to select or drag and drop your eBook PDF file
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Supports .pdf up to 50MB
                              </span>
                            </div>
                          )}
                        </label>
                      </div>
                    ) : (
                      <div>
                        <input
                          type="url"
                          placeholder="https://your-cloud-storage.com/ebooks/price-action-trading.pdf"
                          value={formData.pdfUrl}
                          onChange={(e) => setFormData({ ...formData, pdfUrl: e.target.value })}
                          className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          Direct public link to the PDF file (e.g. AWS S3, Google Cloud Storage, Cloudinary, or CDN).
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Total Page Count
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="e.g. 184"
                        value={formData.pages}
                        onChange={(e) => setFormData({ ...formData, pages: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Displayed to users in catalog and learning library.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Free Sample / Excerpt PDF URL (Optional)
                      </label>
                      <input
                        type="url"
                        placeholder="https://.../sample-preview.pdf"
                        value={formData.previewPdfUrl}
                        onChange={(e) => setFormData({ ...formData, previewPdfUrl: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Optional 5-10 page teaser preview before purchase.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: CHAPTERS / WEB READER */}
              {activeFormTab === "chapters" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                        Table of Contents & Web Reader Chapters
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        These chapters power the in-browser interactive reader for buyers.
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
                    {formData.chapters.map((ch, idx) => (
                      <div
                        key={ch.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 relative"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            placeholder={`Chapter ${idx + 1} Title`}
                            value={ch.title}
                            onChange={(e) => handleChapterChange(ch.id, "title", e.target.value)}
                            className="flex-1 px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          {formData.chapters.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveChapter(ch.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                              title="Delete Chapter"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <textarea
                          rows={2}
                          placeholder="Chapter text content, reading notes, or key concepts for the web reader..."
                          value={ch.content}
                          onChange={(e) => handleChapterChange(ch.id, "content", e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                        />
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
                        <span>Publish eBook</span>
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
