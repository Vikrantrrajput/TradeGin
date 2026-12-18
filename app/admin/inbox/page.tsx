"use client";

import { useState, useEffect } from "react";
import {
  Inbox,
  Mail,
  MailOpen,
  CheckCircle2,
  Search,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  X,
  Phone,
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  UserCheck,
} from "lucide-react";

type ContactStatus = "UNREAD" | "READ" | "RESOLVED";

interface ContactMessageItem {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: ContactStatus;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
  resolvedAt: string | null;
}

interface InboxCounts {
  total: number;
  unread: number;
  read: number;
  resolved: number;
}

interface PaginationInfo {
  page: number;
  limit: number;
  totalMatching: number;
  totalPages: number;
}

type DeleteConfirmState =
  | { mode: "single"; ids: [string]; subject: string }
  | { mode: "bulk"; ids: string[] }
  | null;

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: ContactStatus }) {
  if (status === "UNREAD") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Unread
      </span>
    );
  }
  if (status === "RESOLVED") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" />
        Resolved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
      <MailOpen className="w-3 h-3" />
      Read
    </span>
  );
}

export default function AdminInboxPage() {
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);
  const [counts, setCounts] = useState<InboxCounts>({ total: 0, unread: 0, read: 0, resolved: 0 });
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 15,
    totalMatching: 0,
    totalPages: 1,
  });

  const [statusFilter, setStatusFilter] = useState<"ALL" | ContactStatus>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [successBanner, setSuccessBanner] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeMessage, setActiveMessage] = useState<ContactMessageItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const notifySidebar = () => {
    window.dispatchEvent(new CustomEvent("tradegin:inbox-updated"));
  };

  const triggerReload = () => {
    setLoading(true);
    setErrorBanner("");
    setReloadNonce((n) => n + 1);
  };

  useEffect(() => {
    let cancelled = false;
    async function fetchInboxData() {
      try {
        const params = new URLSearchParams({
          status: statusFilter,
          page: String(page),
          limit: "15",
        });
        if (appliedSearch) params.set("q", appliedSearch);

        const res = await fetch(`/api/admin/inbox?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data?.success) {
          setErrorBanner(data?.error || "Failed to load inbox messages.");
          return;
        }

        setMessages(data.messages || []);
        setCounts(data.counts || { total: 0, unread: 0, read: 0, resolved: 0 });
        setPagination(data.pagination || { page: 1, limit: 15, totalMatching: 0, totalPages: 1 });
        setSelectedIds([]);
        window.dispatchEvent(new CustomEvent("tradegin:inbox-updated"));
      } catch {
        if (!cancelled) {
          setErrorBanner("Network error while loading customer inbox.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchInboxData();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, appliedSearch, page, reloadNonce]);

  const handleStatusAction = async (
    msgId: string,
    action: "MARK_READ" | "MARK_UNREAD" | "RESOLVE" | "REOPEN",
    silent = false
  ) => {
    if (!silent) setActionLoading(true);
    setErrorBanner("");
    try {
      const res = await fetch(`/api/admin/inbox/${msgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorBanner(data?.error || "Failed to update message status.");
        return null;
      }

      const updated: ContactMessageItem = data.message;
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (data.counts) setCounts(data.counts);
      setActiveMessage((prev) => (prev && prev.id === updated.id ? updated : prev));
      notifySidebar();

      if (!silent) {
        const labels: Record<typeof action, string> = {
          MARK_READ: "Message marked as read.",
          MARK_UNREAD: "Message marked as unread.",
          RESOLVE: "Message marked as resolved.",
          REOPEN: "Resolved message reopened.",
        };
        setSuccessBanner(labels[action]);
      }
      return updated;
    } catch {
      setErrorBanner("Network error updating message status.");
      return null;
    } finally {
      if (!silent) setActionLoading(false);
    }
  };

  const handleOpenMessage = async (msg: ContactMessageItem) => {
    setCopiedEmail(false);
    setSuccessBanner("");
    setActiveMessage(msg);
    if (msg.status === "UNREAD") {
      await handleStatusAction(msg.id, "MARK_READ", true);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    setActionLoading(true);
    setErrorBanner("");
    setSuccessBanner("");

    try {
      if (deleteConfirm.mode === "single") {
        const targetId = deleteConfirm.ids[0];
        const res = await fetch(`/api/admin/inbox/${targetId}`, {
          method: "DELETE",
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          setErrorBanner(data?.error || "Failed to delete message.");
          return;
        }
        if (activeMessage?.id === targetId) setActiveMessage(null);
        setSuccessBanner("Message permanently deleted.");
      } else {
        const res = await fetch("/api/admin/inbox", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: deleteConfirm.ids }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          setErrorBanner(data?.error || "Failed to delete selected messages.");
          return;
        }
        if (activeMessage && deleteConfirm.ids.includes(activeMessage.id)) {
          setActiveMessage(null);
        }
        setSuccessBanner(`${data.deletedCount} selected message(s) permanently deleted.`);
      }

      setDeleteConfirm(null);
      setSelectedIds([]);
      triggerReload();
    } catch {
      setErrorBanner("Network error while deleting messages.");
    } finally {
      setActionLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allOnPageSelected = messages.length > 0 && messages.every((m) => selectedIds.includes(m.id));
  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(messages.map((m) => m.id));
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setErrorBanner("Could not copy email to clipboard.");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6 sm:space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-1">
            <Inbox className="w-4 h-4 text-amber-500" />
            <span>Customer Inquiries</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Admin Inbox
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Review, triage, reply via your email client, or permanently remove Contact Us submissions.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerReload}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Messages
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              {counts.total}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Unread
            </div>
            <div className="text-2xl sm:text-3xl font-black text-amber-600 mt-1">
              {counts.unread}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Inbox className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Resolved
            </div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">
              {counts.resolved}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorBanner && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner("")} className="p-1 text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{successBanner}</span>
          <button type="button" onClick={() => setSuccessBanner("")} className="p-1 text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search, Status Filters, & Bulk Toolbar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "ALL", label: `All (${counts.total})` },
                { key: "UNREAD", label: `Unread (${counts.unread})` },
                { key: "READ", label: `Read (${counts.read})` },
                { key: "RESOLVED", label: `Resolved (${counts.resolved})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  statusFilter === tab.key
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72 min-w-0">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (e.target.value === "" && appliedSearch !== "") {
                    setAppliedSearch("");
                    setPage(1);
                  }
                }}
                placeholder="Search name, email, subject, message..."
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0"
            >
              Search
            </button>
          </form>
        </div>

        {/* Bulk selection bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-950 text-white">
            <span className="text-xs font-bold px-2">
              {selectedIds.length} message(s) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirm({ mode: "bulk", ids: selectedIds })}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Messages Container */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
            Loading customer inbox...
          </div>
        ) : messages.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Inbox className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-bold text-slate-800">No messages found</p>
            <p className="text-xs text-slate-500 mt-1">
              {appliedSearch || statusFilter !== "ALL"
                ? "Try clearing your search query or switching status filter."
                : "Customer submissions from the Contact Us page will appear here."}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                    <th className="py-4 px-5 w-10">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all messages on page"
                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                      />
                    </th>
                    <th className="py-4 px-4">Status</th>
                    <th className="py-4 px-4">Sender</th>
                    <th className="py-4 px-4">Subject &amp; Preview</th>
                    <th className="py-4 px-4">Received</th>
                    <th className="py-4 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {messages.map((msg) => {
                    const isUnread = msg.status === "UNREAD";
                    return (
                      <tr
                        key={msg.id}
                        className={`transition-colors ${
                          isUnread ? "bg-amber-50/25 hover:bg-amber-50/50" : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="py-4 px-5 align-top">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(msg.id)}
                            onChange={() => toggleSelect(msg.id)}
                            aria-label={`Select message from ${msg.name}`}
                            className="mt-0.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                          />
                        </td>
                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <StatusBadge status={msg.status} />
                        </td>
                        <td className="py-4 px-4 align-top max-w-[220px]">
                          <div className="flex items-center gap-1.5">
                            <span className={`truncate ${isUnread ? "font-black text-slate-900" : "font-bold text-slate-800"}`}>
                              {msg.name}
                            </span>
                            {msg.userId && (
                              <span title="Registered TradeGin customer" className="text-emerald-600 shrink-0">
                                <UserCheck className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{msg.email}</div>
                          {msg.phone && (
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                              {msg.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4 align-top max-w-md">
                          <button
                            type="button"
                            onClick={() => void handleOpenMessage(msg)}
                            className="text-left group w-full"
                          >
                            <div className={`truncate group-hover:text-amber-700 transition-colors ${isUnread ? "font-black text-slate-900" : "font-bold text-slate-800"}`}>
                              {msg.subject}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 break-words">
                              {msg.message}
                            </div>
                          </button>
                        </td>
                        <td className="py-4 px-4 align-top text-[11px] text-slate-500 whitespace-nowrap">
                          {formatDateTime(msg.createdAt)}
                        </td>
                        <td className="py-4 px-5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenMessage(msg)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteConfirm({ mode: "single", ids: [msg.id], subject: msg.subject })
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              aria-label={`Delete message ${msg.subject}`}
                              title="Delete permanently"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (320px - 767px) */}
            <div className="md:hidden divide-y divide-slate-100">
              <div className="px-4 py-3 bg-slate-50 flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllPage}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Select all on page</span>
                </label>
                <span className="text-[11px] text-slate-500">{pagination.totalMatching} total</span>
              </div>

              {messages.map((msg) => {
                const isUnread = msg.status === "UNREAD";
                return (
                  <div
                    key={msg.id}
                    className={`p-4 space-y-2.5 ${isUnread ? "bg-amber-50/30" : "bg-white"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(msg.id)}
                          onChange={() => toggleSelect(msg.id)}
                          aria-label={`Select message from ${msg.name}`}
                          className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 shrink-0"
                        />
                        <StatusBadge status={msg.status} />
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatDateTime(msg.createdAt)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleOpenMessage(msg)}
                      className="block w-full text-left space-y-1"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`text-sm truncate ${isUnread ? "font-black text-slate-900" : "font-bold text-slate-800"}`}>
                          {msg.name}
                        </span>
                        {msg.userId && <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </div>
                      <div className="text-xs text-slate-500 break-all">{msg.email}</div>
                      {msg.phone && (
                        <div className="text-[11px] text-slate-500 font-mono">{msg.phone}</div>
                      )}
                      <div className={`text-xs pt-1 break-words ${isUnread ? "font-bold text-slate-900" : "font-semibold text-slate-800"}`}>
                        {msg.subject}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 break-words">
                        {msg.message}
                      </p>
                    </button>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenMessage(msg)}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                      >
                        Open Message
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({ mode: "single", ids: [msg.id], subject: msg.subject })
                        }
                        className="p-2 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete message ${msg.subject}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-500 font-medium">
                Page {pagination.page} of {pagination.totalPages} ({pagination.totalMatching} matching)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-100"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.min(pagination.totalPages, p + 1));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-100"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Full Message Detail Dialog */}
      {activeMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col my-auto">
            {/* Dialog Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={activeMessage.status} />
                  {activeMessage.userId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      <UserCheck className="w-3 h-3" /> Registered Account
                    </span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 break-words">
                  {activeMessage.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveMessage(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                aria-label="Close message details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dialog Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-400">From</div>
                    <div className="text-sm font-bold text-slate-900">{activeMessage.name}</div>
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatDateTime(activeMessage.createdAt)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-slate-700 break-all">{activeMessage.email}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail(activeMessage.email)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-bold"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy Email
                      </>
                    )}
                  </button>
                </div>

                {activeMessage.phone && (
                  <div className="flex items-center gap-1.5 text-slate-700 font-mono text-xs pt-0.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{activeMessage.phone}</span>
                  </div>
                )}
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Message Content
                </div>
                <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  {activeMessage.message}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                Replying opens your device&apos;s default email app. TradeGin does not automatically send email replies from this console.
              </div>
            </div>

            {/* Dialog Footer Actions */}
            <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`mailto:${encodeURIComponent(activeMessage.email)}?subject=${encodeURIComponent(
                    `Re: ${activeMessage.subject}`
                  )}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Reply via Email App
                </a>

                {activeMessage.status === "UNREAD" ? (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleStatusAction(activeMessage.id, "MARK_READ")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold disabled:opacity-50"
                  >
                    <MailOpen className="w-3.5 h-3.5" />
                    Mark as Read
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleStatusAction(activeMessage.id, "MARK_UNREAD")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Mark as Unread
                  </button>
                )}

                {activeMessage.status === "RESOLVED" ? (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleStatusAction(activeMessage.id, "REOPEN")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reopen Message
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleStatusAction(activeMessage.id, "RESOLVE")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark as Resolved
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() =>
                  setDeleteConfirm({
                    mode: "single",
                    ids: [activeMessage.id],
                    subject: activeMessage.subject,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {deleteConfirm.mode === "bulk"
                    ? `Delete ${deleteConfirm.ids.length} Selected Message(s)?`
                    : "Permanently Delete Message?"}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {deleteConfirm.mode === "bulk"
                    ? `This will permanently remove ${deleteConfirm.ids.length} selected customer enquiry message(s) from the database. This action cannot be undone.`
                    : `This will permanently remove "${deleteConfirm.subject}" from the database. This action cannot be undone.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {actionLoading ? "Deleting..." : "Confirm Permanent Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
