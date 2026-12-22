"use client";

import { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Loader2,
  Sparkles,
  RefreshCw,
  X,
  AlertCircle,
  Target,
  Eye,
  FileText,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { AdminMediaUploader } from "@/components/admin/AdminMediaUploader";

interface BundledPdfOption {
  id: string;
  label: string;
  fileKey: string;
  fileName: string;
  available: boolean;
  sizeBytes?: number;
}

interface StrategyItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  timeframe: string;
  winRate: string;
  riskReward: string;
  market: string;
  description: string;
  rules: string[];
  whatYouWillLearn?: string[];
  indicatorBadge: string | null;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  price?: number;
  coverImage?: string | null;
  fileKey?: string | null;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  pages?: number | null;
  active: boolean;
  featured: boolean;
  createdAt: string;
}

export default function AdminStrategiesPage() {
  const [strategies, setStrategies] = useState<StrategyItem[]>([]);
  const [bundledPdfs, setBundledPdfs] = useState<BundledPdfOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [formData, setFormData] = useState({
    title: "",
    slug: "",
    category: "Intraday Strategy",
    timeframe: "15m / Daily",
    winRate: "Rule-Based",
    riskReward: "1:2.5",
    market: "Nifty & Bank Nifty",
    description: "",
    rulesText: "",
    whatYouWillLearnText: "",
    indicatorBadge: "Pure Price Action",
    difficulty: "Intermediate" as "Beginner" | "Intermediate" | "Advanced",
    price: "0",
    pages: "",
    coverImage: "",
    coverAssetId: "",
    pdfUrl: "",
    pdfAssetId: "",
    pdfFileName: "",
    pdfSizeBytes: null as number | null,
    active: true,
    featured: false,
  });

  const fetchStrategies = useCallback(async () => {
    setLoading(true);
    try {
      const [res, bundledRes] = await Promise.all([
        fetch("/api/admin/strategies", { cache: "no-store" }),
        fetch("/api/admin/media/bundled", { cache: "no-store" }),
      ]);
      const data = await res.json();
      if (data.success && Array.isArray(data.strategies)) {
        setStrategies(data.strategies);
      }
      if (bundledRes.ok) {
        const bundledData = await bundledRes.json();
        if (Array.isArray(bundledData?.bundledPdfs)) {
          setBundledPdfs(bundledData.bundledPdfs);
        }
      }
    } catch (err) {
      console.error("Failed to load strategies:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStrategies();
  }, [fetchStrategies]);

  const showFeedback = (text: string, type: "success" | "error") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleOpenCreateModal = () => {
    setFormData({
      title: "",
      slug: "",
      category: "Intraday Strategy",
      timeframe: "15m / Daily",
      winRate: "Rule-Based",
      riskReward: "1:2.5",
      market: "Nifty & Bank Nifty",
      description: "",
      rulesText: "",
      whatYouWillLearnText: "",
      indicatorBadge: "Pure Price Action",
      difficulty: "Intermediate",
      price: "0",
      pages: "",
      coverImage: "",
      coverAssetId: "",
      pdfUrl: "",
      pdfAssetId: "",
      pdfFileName: "",
      pdfSizeBytes: null,
      active: true,
      featured: false,
    });
    setIsEditing(false);
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: StrategyItem) => {
    setFormData({
      title: item.title,
      slug: item.slug,
      category: item.category,
      timeframe: item.timeframe || "",
      winRate: item.winRate || "",
      riskReward: item.riskReward || "",
      market: item.market || "",
      description: item.description,
      rulesText: (item.rules || []).join("\n"),
      whatYouWillLearnText: (item.whatYouWillLearn || []).join("\n"),
      indicatorBadge: item.indicatorBadge || "Pure Price Action",
      difficulty: item.difficulty,
      price: String(item.price ?? 0),
      pages: item.pages ? String(item.pages) : "",
      coverImage: item.coverImage || "",
      coverAssetId: "",
      pdfUrl: item.fileKey || "",
      pdfAssetId: "",
      pdfFileName: item.fileName || "",
      pdfSizeBytes: item.fileSizeBytes ?? null,
      active: item.active,
      featured: item.featured,
    });
    setIsEditing(true);
    setEditingId(item.id);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const rules = formData.rulesText
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);

    const whatYouWillLearn = formData.whatYouWillLearnText
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);

    const payload = {
      title: formData.title,
      slug: formData.slug || undefined,
      category: formData.category.trim() || "Trading Strategy",
      timeframe: formData.timeframe.trim() || undefined,
      winRate: formData.winRate.trim() || undefined,
      riskReward: formData.riskReward.trim() || undefined,
      market: formData.market.trim() || undefined,
      description: formData.description,
      rules,
      whatYouWillLearn,
      indicatorBadge: formData.indicatorBadge.trim() || undefined,
      difficulty: formData.difficulty,
      price: Number(formData.price || 0),
      pages: formData.pages ? Number(formData.pages) : null,
      coverImage: formData.coverImage || null,
      coverAssetId: formData.coverAssetId || null,
      pdfUrl: formData.pdfUrl || null,
      pdfAssetId: formData.pdfAssetId || null,
      fileName: formData.pdfFileName || null,
      active: formData.active,
      featured: formData.featured,
    };

    try {
      const url = isEditing ? `/api/admin/strategies/${editingId}` : "/api/admin/strategies";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Operation failed");
      }

      showFeedback(
        isEditing ? "Strategy updated successfully" : "New strategy published successfully",
        "success"
      );
      setIsModalOpen(false);
      fetchStrategies();
    } catch (err: any) {
      showFeedback(err.message || "Failed to save strategy", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete the strategy "${title}"?`)) return;

    try {
      const res = await fetch(`/api/admin/strategies/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete strategy");
      }
      showFeedback("Strategy deleted successfully", "success");
      fetchStrategies();
    } catch (err: any) {
      showFeedback(err.message || "Deletion failed", "error");
    }
  };

  const handleToggle = async (item: StrategyItem, field: "active" | "featured") => {
    try {
      const res = await fetch(`/api/admin/strategies/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !item[field] }),
      });
      const data = await res.json();
      if (data.success) {
        setStrategies((prev) =>
          prev.map((s) => (s.id === item.id ? { ...s, [field]: !item[field] } : s))
        );
      }
    } catch (err) {
      console.error("Failed to toggle status:", err);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Trading Strategies Management
            </h1>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Publish and curate institutional-grade trading setups, execution rules, and win-rate playbooks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchStrategies}
            className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" /> Add New Strategy
          </button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 text-sm font-semibold border ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          {feedback.text}
        </div>
      )}

      {/* Strategies List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-emerald-500" />
            <p className="text-sm">Loading trading strategies...</p>
          </div>
        ) : strategies.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
              <TrendingUp className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-1">No Trading Strategies Yet</h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto mb-6">
              Create your first trading playbook with backtested stats and execution rules to display on the public site.
            </p>
            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" /> Create First Strategy
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Strategy & Category</th>
                  <th className="px-6 py-4">Price &amp; Format</th>
                  <th className="px-6 py-4">Market & Timeframe</th>
                  <th className="px-6 py-4">Win Rate / RR</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Featured</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {strategies.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                        <span className="text-emerald-600 font-semibold">{item.category}</span>
                        <span>•</span>
                        <span>{item.indicatorBadge || "Pure Price Action"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-black text-slate-900">
                        {item.price && Number(item.price) > 0
                          ? `₹${Number(item.price).toLocaleString("en-IN")}`
                          : "Free"}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        {item.fileKey ? (
                          <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                            <FileText className="w-3 h-3" /> PDF Attached
                          </span>
                        ) : (
                          <span>Rules Only</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-800 font-semibold">{item.market}</div>
                      <div className="text-xs text-slate-400">{item.timeframe}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                        <Target className="w-3.5 h-3.5" /> {item.winRate}
                      </span>
                      <span className="text-xs text-slate-400 ml-2">({item.riskReward})</span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleToggle(item, "active")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                          item.active
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {item.active ? "Published" : "Draft"}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleToggle(item, "featured")}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                          item.featured
                            ? "bg-amber-100 text-amber-800"
                            : "text-slate-400 hover:text-slate-600"
                        }`}
                      >
                        <Sparkles className="w-3 h-3" /> {item.featured ? "Featured" : "Standard"}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/strategies/${item.slug}`}
                          target="_blank"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                          title="View Public Page"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleOpenEditModal(item)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id, item.title)}
                          className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-8 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                {isEditing ? "Edit Trading Strategy" : "Publish New Strategy"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Strategy Title *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Bank Nifty 15-Minute Opening Range Breakout"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    placeholder="e.g. Intraday Index, Options Buying"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Market
                  </label>
                  <input
                    type="text"
                    value={formData.market}
                    onChange={(e) => setFormData({ ...formData, market: e.target.value })}
                    placeholder="e.g. Nifty & Bank Nifty, Equity Cash"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Timeframe
                  </label>
                  <input
                    type="text"
                    value={formData.timeframe}
                    onChange={(e) => setFormData({ ...formData, timeframe: e.target.value })}
                    placeholder="e.g. 5m / 15m"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Win Rate
                  </label>
                  <input
                    type="text"
                    value={formData.winRate}
                    onChange={(e) => setFormData({ ...formData, winRate: e.target.value })}
                    placeholder="e.g. 72%"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Risk : Reward
                  </label>
                  <input
                    type="text"
                    value={formData.riskReward}
                    onChange={(e) => setFormData({ ...formData, riskReward: e.target.value })}
                    placeholder="e.g. 1:2.5"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Difficulty Level
                  </label>
                  <select
                    value={formData.difficulty}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        difficulty: e.target.value as "Beginner" | "Intermediate" | "Advanced",
                      })
                    }
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Indicator Badge
                  </label>
                  <input
                    type="text"
                    value={formData.indicatorBadge}
                    onChange={(e) => setFormData({ ...formData, indicatorBadge: e.target.value })}
                    placeholder="e.g. Pure Price Action, VWAP + EMA"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Selling Price (₹) — 0 for Free
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    placeholder="e.g. 499 (or 0 for free)"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    PDF Pages (Optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.pages}
                    onChange={(e) => setFormData({ ...formData, pages: e.target.value })}
                    placeholder="e.g. 12"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
              </div>

              <AdminMediaUploader
                purpose="STRATEGY_COVER"
                label="Strategy Cover Image"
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

              {/* Protected Strategy PDF Source: Option 1 Direct Device Upload + Option 2 Bundled PDF */}
              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-600" />
                    <span>Strategy PDF Source (Optional for Rules-Only)</span>
                  </label>
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                    PROTECTED STRATEGY PDF
                  </span>
                </div>

                <AdminMediaUploader
                  purpose="STRATEGY_PDF"
                  label="1. Upload PDF from Device"
                  accept="application/pdf,.pdf"
                  maxSizeMb={3}
                  productId={editingId}
                  currentValue={formData.pdfUrl.startsWith("bundled:") ? "" : formData.pdfUrl}
                  currentFileName={formData.pdfUrl.startsWith("bundled:") ? "" : formData.pdfFileName}
                  currentSizeBytes={formData.pdfUrl.startsWith("bundled:") ? null : formData.pdfSizeBytes}
                  helperText="Select a PDF from phone or computer (up to 3 MB). Stored privately and streamed via the watermarked reader."
                  accentColor="indigo"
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

                <div className="pt-2 border-t border-indigo-200/70 space-y-2">
                  <label className="block text-xs font-bold text-indigo-950 uppercase tracking-wider">
                    2. Assign Existing Registered Bundled PDF
                  </label>
                  <select
                    aria-label="Assign Existing Registered Bundled PDF"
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
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="">-- Optional: Select a registered bundled PDF --</option>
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
                        Assigned file:{" "}
                        <strong className="text-slate-900">
                          {formData.pdfFileName || formData.pdfUrl.replace("bundled:", "")}
                        </strong>
                      </span>
                      <div className="flex items-center gap-3">
                        <a
                          href={`/api/admin/media/bundled?preview=${encodeURIComponent(formData.pdfUrl.replace("bundled:", ""))}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline"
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
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Detailed concept, edge, and market conditions for this strategy..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  What This Playbook Covers (one point per line, optional)
                </label>
                <textarea
                  rows={2}
                  value={formData.whatYouWillLearnText}
                  onChange={(e) => setFormData({ ...formData, whatYouWillLearnText: e.target.value })}
                  placeholder="Entry trigger confirmation rules&#10;Position sizing and stop-loss placement"
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Execution Rules Checklist (one per line, optional for PDF strategies)
                </label>
                <textarea
                  rows={4}
                  value={formData.rulesText}
                  onChange={(e) => setFormData({ ...formData, rulesText: e.target.value })}
                  placeholder="1. Wait for 15-min range high/low break with volume&#10;2. Confirm EMA 9 > EMA 21 crossover&#10;3. Set Stop Loss at candle swing low"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono"
                />
              </div>

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <span className="text-sm font-semibold text-slate-700">Published (Visible to public)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.featured}
                    onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                    className="w-4 h-4 text-amber-500 rounded border-slate-300 focus:ring-amber-500"
                  />
                  <span className="text-sm font-semibold text-slate-700">Featured Setup</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isEditing ? "Update Strategy" : "Publish Strategy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

