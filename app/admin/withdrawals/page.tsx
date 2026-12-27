"use client";

import { Fragment, useState, useEffect, useCallback } from "react";
import {
  Check,
  X,
  Clock,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Banknote,
  History,
  AlertTriangle,
} from "lucide-react";
import {
  formatCurrencyInr,
  type AdminWithdrawalSummary,
} from "@/lib/withdrawal-summary";

interface AuditEntry {
  id: string;
  action: string;
  actor: string;
  createdAt: string;
  metadata?: string | null;
}

interface WithdrawalItem {
  id: string;
  userId: string;
  user: string;
  email: string;
  isSelfRequest?: boolean;
  amount: number;
  upiId: string;
  maskedUpiId?: string;
  requestedAt: string;
  processedAt?: string;
  completedAt?: string;
  status: "PENDING" | "APPROVED" | "PROCESSING" | "COMPLETED" | "REJECTED";
  reference?: string;
  settledBy?: string;
  eligibility?: {
    currentBalance: number;
    totalCredited: number;
    totalReversed: number;
    rewardedReferrals: number;
  };
  auditHistory?: AuditEntry[];
}

export default function AdminWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [summary, setSummary] = useState<AdminWithdrawalSummary | null>(null);
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(false);
  const [activeAdminCount, setActiveAdminCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("ALL");

  const [bannerError, setBannerError] = useState("");
  const [bannerSuccess, setBannerSuccess] = useState("");

  // Inline modal/action state (replaces unsafe browser prompt/alert)
  const [activeAction, setActiveAction] = useState<{
    id: string;
    mode: "MARK_PAID" | "MARK_INITIATED" | "REJECT" | "FLAG_EXCEPTION" | "RECONCILE_RELEASE";
    input: string;
    reconciliationRef?: string;
    bankVerifiedFailed?: boolean;
  } | null>(null);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const fetchAdminWithdrawals = useCallback(async () => {
    const res = await fetch("/api/admin/withdrawals", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to load withdrawals");
    }
    return data as {
      withdrawals?: WithdrawalItem[];
      summary?: AdminWithdrawalSummary;
      withdrawalsEnabled?: boolean;
      activeAdminCount?: number;
    };
  }, []);

  const loadWithdrawals = async () => {
    try {
      setLoading(true);
      setBannerError("");
      const data = await fetchAdminWithdrawals();
      setWithdrawals(data.withdrawals || []);
      if (data.summary) setSummary(data.summary);
      setWithdrawalsEnabled(data.withdrawalsEnabled === true);
      if (typeof data.activeAdminCount === "number") {
        setActiveAdminCount(data.activeAdminCount);
      }
    } catch (err: unknown) {
      console.error("Failed to load withdrawals:", err);
      setBannerError(err instanceof Error ? err.message : "Network error while loading withdrawal queue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchAdminWithdrawals()
      .then((data) => {
        if (!active) return;
        setWithdrawals(data.withdrawals || []);
        if (data.summary) setSummary(data.summary);
        setWithdrawalsEnabled(data.withdrawalsEnabled === true);
        if (typeof data.activeAdminCount === "number") {
          setActiveAdminCount(data.activeAdminCount);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        console.error("Failed to load withdrawals:", err);
        setBannerError(err instanceof Error ? err.message : "Network error while loading withdrawal queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAdminWithdrawals]);

  const executeAction = async ({
    withdrawalId,
    action,
    reference,
    reason,
    reconciliationRef,
    bankVerifiedFailed,
  }: {
    withdrawalId: string;
    action: "APPROVE" | "MARK_INITIATED" | "MARK_PAID" | "REJECT" | "FLAG_EXCEPTION" | "RECONCILE_RELEASE";
    reference?: string;
    reason?: string;
    reconciliationRef?: string;
    bankVerifiedFailed?: boolean;
  }) => {
    try {
      setActionLoading(withdrawalId);
      setBannerError("");
      setBannerSuccess("");

      const res = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawalId,
          action,
          reference,
          reason,
          reconciliationRef,
          bankVerifiedFailed,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error || "Withdrawal action failed");
        return;
      }

      setActiveAction(null);
      setBannerSuccess(data.message || "Withdrawal updated successfully");
      await loadWithdrawals();
    } catch {
      setBannerError("Error updating withdrawal status");
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = withdrawals.filter((w) => (filter === "ALL" ? true : w.status === filter));

  const pendingCount = summary?.pendingCount ?? withdrawals.filter((w) => w.status === "PENDING").length;
  const approvedCount = summary?.approvedCount ?? withdrawals.filter((w) => w.status === "APPROVED").length;
  const completedCount = summary?.completedCount ?? withdrawals.filter((w) => w.status === "COMPLETED").length;

  const sumStatus = (status: WithdrawalItem["status"]) =>
    Math.round(
      withdrawals
        .filter((w) => w.status === status)
        .reduce((acc, w) => acc + Math.round(Number(w.amount || 0) * 100), 0)
    ) / 100;

  const pendingAmount = summary?.pendingAmount ?? sumStatus("PENDING");
  const approvedAmount = summary?.approvedAmount ?? sumStatus("APPROVED");
  const processingAmount = summary?.processingAmount ?? sumStatus("PROCESSING");
  const processingCount = summary?.processingCount ?? withdrawals.filter((w) => w.status === "PROCESSING").length;
  const totalPaid = summary?.totalPaid ?? sumStatus("COMPLETED");
  const remainingToBePaid =
    summary?.remainingToBePaid ??
    Math.round((pendingAmount + approvedAmount + processingAmount) * 100) / 100;
  const outstandingCount = summary?.outstandingCount ?? pendingCount + approvedCount + processingCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Manual UPI Withdrawal Queue
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Strict two-step manual settlement workflow: PENDING &rarr; APPROVED &rarr; PAID (UTR verified), with atomic ledger reservation &amp; release.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              withdrawalsEnabled
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {withdrawalsEnabled ? "Customer Requests: ENABLED" : "Customer Requests: DISABLED"}
          </span>
          <button
            onClick={loadWithdrawals}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">Awaiting Approval</div>
          <div className="text-xl font-black text-amber-600 mt-1">
            {pendingCount} {pendingCount === 1 ? "request" : "requests"}
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatCurrencyInr(pendingAmount)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">Approved (Ready to Pay)</div>
          <div className="text-xl font-black text-indigo-600 mt-1">
            {approvedCount} {approvedCount === 1 ? "request" : "requests"}
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatCurrencyInr(approvedAmount)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-400">Settled &amp; Paid Out</div>
          <div className="text-xl font-black text-emerald-600 mt-1">
            {completedCount} {completedCount === 1 ? "request" : "requests"}
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatCurrencyInr(totalPaid)}
          </div>
        </div>
      </div>

      {/* Payout Reconciliation Summary */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Paid
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {formatCurrencyInr(totalPaid)}
            </div>
            <div className="text-[11px] text-emerald-800/80 mt-0.5 font-medium">
              {completedCount} settled PAID withdrawal{completedCount === 1 ? "" : "s"}
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Remaining to Be Paid
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1">
              {formatCurrencyInr(remainingToBePaid)}
            </div>
            <div className="text-[11px] text-amber-900/80 mt-0.5 font-medium">
              {outstandingCount} unresolved request{outstandingCount === 1 ? "" : "s"} (Pending, Approved, Initiated / Exception Hold)
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Totals summarize all withdrawal requests across statuses where funds are reserved or paid out. Rejected/released requests are excluded from Remaining to Be Paid, and unrequested customer wallet balances are excluded from the withdrawal queue.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {["ALL", "PENDING", "APPROVED", "PROCESSING", "COMPLETED", "REJECTED"].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              filter === tab
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab === "COMPLETED" ? "PAID (COMPLETED)" : tab === "PROCESSING" ? "EXCEPTION HOLD" : tab}
          </button>
        ))}
      </div>

      {activeAdminCount !== null && activeAdminCount < 2 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-bold">Single-ADMIN Mode Active ({activeAdminCount} ADMIN): </span>
            Routine customer payouts (<code className="font-mono">PENDING &rarr; APPROVED &rarr; PAID</code>) and pre-approval rejections work normally with 1 ADMIN. Releasing reserved funds after approval (<code className="font-mono">Reconcile &amp; Release</code>) and self-withdrawals enforce dual-admin separation of duties and require a second designated ADMIN account.
          </div>
        </div>
      )}

      {bannerError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            Loading withdrawal requests...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <Clock className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            No withdrawal requests match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                  <th className="py-4 px-5">Request &amp; Time</th>
                  <th className="py-4 px-5">Customer &amp; Eligibility</th>
                  <th className="py-4 px-5">Amount</th>
                  <th className="py-4 px-5">Payout UPI</th>
                  <th className="py-4 px-5">Status &amp; UTR</th>
                  <th className="py-4 px-5 text-right">Review &amp; Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((w) => (
                  <Fragment key={w.id}>
                    <tr className="hover:bg-slate-50/50 align-top">
                      <td className="py-4 px-5">
                        <div className="font-mono font-bold text-slate-900">{w.id}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{w.requestedAt}</div>
                        <button
                          type="button"
                          onClick={() => setExpandedAuditId(expandedAuditId === w.id ? null : w.id)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-500"
                        >
                          <History className="w-3 h-3" />
                          Audit ({w.auditHistory?.length || 0})
                        </button>
                      </td>
                      <td className="py-4 px-5">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span>{w.user}</span>
                          {w.isSelfRequest && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              Self-Locked
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{w.email}</div>
                        {w.eligibility && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                w.eligibility.currentBalance < 0
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-slate-100"
                              }`}
                            >
                              {w.eligibility.currentBalance < 0
                                ? `Refund Deficit: -₹${Math.abs(w.eligibility.currentBalance)}`
                                : `Net Bal: ₹${w.eligibility.currentBalance}`}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                              Credited: ₹{w.eligibility.totalCredited}
                            </span>
                            {w.eligibility.totalReversed > 0 && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700">
                                Reversed: ₹{w.eligibility.totalReversed}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              Refs: {w.eligibility.rewardedReferrals}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-5 font-black text-slate-900 text-sm">
                        ₹{w.amount}
                      </td>
                      <td className="py-4 px-5 font-mono text-slate-700 font-semibold">
                        <div>{w.upiId}</div>
                        {w.status === "COMPLETED" && (
                          <div className="text-[10px] text-slate-400 font-sans">Masked post-settlement</div>
                        )}
                      </td>
                      <td className="py-4 px-5">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            w.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : w.status === "APPROVED"
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                              : w.status === "REJECTED"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : w.status === "PROCESSING"
                              ? "bg-orange-50 text-orange-700 border-orange-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {w.status === "COMPLETED" ? "PAID (COMPLETED)" : w.status}
                        </span>
                        {w.reference && (
                          <div className="mt-1.5 text-[11px] font-mono text-slate-600 break-all">
                            {w.reference}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-5 text-right">
                        {w.isSelfRequest ? (
                          <span className="text-[11px] font-semibold text-rose-600">
                            Requires another ADMIN
                          </span>
                        ) : w.status === "PENDING" ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => executeAction({ withdrawalId: w.id, action: "APPROVE" })}
                              disabled={actionLoading === w.id}
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveAction({ id: w.id, mode: "REJECT", input: "" })
                              }
                              disabled={actionLoading === w.id}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-600 text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        ) : w.status === "APPROVED" || w.status === "PROCESSING" ? (
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveAction({ id: w.id, mode: "MARK_PAID", input: "" })
                              }
                              disabled={actionLoading === w.id}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                            >
                              <Banknote className="w-3.5 h-3.5" /> Mark Paid
                            </button>
                            {w.status === "APPROVED" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveAction({
                                      id: w.id,
                                      mode: "MARK_INITIATED",
                                      input: "",
                                    })
                                  }
                                  disabled={actionLoading === w.id}
                                  className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-colors flex items-center gap-1"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" /> Mark Initiated
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveAction({
                                      id: w.id,
                                      mode: "FLAG_EXCEPTION",
                                      input: "",
                                    })
                                  }
                                  disabled={actionLoading === w.id}
                                  className="px-2.5 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-bold transition-colors flex items-center gap-1"
                                >
                                  <AlertCircle className="w-3.5 h-3.5" /> Flag Exception
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setActiveAction({
                                  id: w.id,
                                  mode: "RECONCILE_RELEASE",
                                  input: "",
                                  reconciliationRef: "",
                                  bankVerifiedFailed: false,
                                })
                              }
                              disabled={actionLoading === w.id}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Reconcile &amp; Release
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500 font-semibold space-y-0.5">
                            <div>
                              {w.completedAt ? `Paid: ${w.completedAt}` : w.processedAt || "Finalized"}
                            </div>
                            {w.status === "COMPLETED" && w.settledBy && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                By: {w.settledBy}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>

                    {activeAction?.id === w.id && (
                      <tr key={`${w.id}-action`} className="bg-slate-50/90">
                        <td colSpan={6} className="px-5 py-4">
                          {activeAction.mode === "RECONCILE_RELEASE" ? (
                            <div className="space-y-3">
                              <div className="text-xs font-bold text-rose-800">
                                Documented Reconciliation Required — Automatic balance reversal is disabled for {w.status} payouts. Confirm bank statement verified non-debit / failure:
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                  type="text"
                                  value={activeAction.reconciliationRef || ""}
                                  onChange={(e) =>
                                    setActiveAction({
                                      ...activeAction,
                                      reconciliationRef: e.target.value,
                                    })
                                  }
                                  placeholder="Bank/Statement Check Ref (e.g. STMT-20261209-U30)"
                                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                                <input
                                  type="text"
                                  value={activeAction.input}
                                  onChange={(e) =>
                                    setActiveAction({ ...activeAction, input: e.target.value })
                                  }
                                  placeholder="Documented finding (>=12 chars, e.g. Bank statement confirms NPCI timeout & no debit)"
                                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                              </div>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(activeAction.bankVerifiedFailed)}
                                    onChange={(e) =>
                                      setActiveAction({
                                        ...activeAction,
                                        bankVerifiedFailed: e.target.checked,
                                      })
                                    }
                                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                                  />
                                  I attest that the bank/UPI statement confirms funds were NOT debited / were returned.
                                </label>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={actionLoading === w.id}
                                    onClick={() =>
                                      executeAction({
                                        withdrawalId: w.id,
                                        action: "RECONCILE_RELEASE",
                                        reconciliationRef: activeAction.reconciliationRef,
                                        reason: activeAction.input,
                                        bankVerifiedFailed: Boolean(activeAction.bankVerifiedFailed),
                                      })
                                    }
                                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Authorize Release
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setActiveAction(null)}
                                    className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                              <div className="text-xs font-bold text-slate-700 shrink-0">
                                {activeAction.mode === "MARK_PAID"
                                  ? "Enter verified Bank / UPI UTR reference:"
                                  : activeAction.mode === "MARK_INITIATED" || activeAction.mode === "FLAG_EXCEPTION"
                                  ? "Payout Initiation / Reconciliation Note:"
                                  : "Rejection Reason (releases reserved funds):"}
                              </div>
                              <input
                                type="text"
                                value={activeAction.input}
                                onChange={(e) =>
                                  setActiveAction({ ...activeAction, input: e.target.value })
                                }
                                placeholder={
                                  activeAction.mode === "MARK_PAID"
                                    ? "e.g. 412345678901 or IMPS-987654321"
                                    : activeAction.mode === "MARK_INITIATED" || activeAction.mode === "FLAG_EXCEPTION"
                                    ? "e.g. Initiated NEFT/UPI via HDFC portal, awaiting UTR"
                                    : "e.g. Invalid UPI VPA / beneficiary mismatch"
                                }
                                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionLoading === w.id}
                                  onClick={() =>
                                    executeAction({
                                      withdrawalId: w.id,
                                      action: activeAction.mode,
                                      reference:
                                        activeAction.mode === "MARK_PAID"
                                          ? activeAction.input
                                          : undefined,
                                      reason:
                                        activeAction.mode !== "MARK_PAID"
                                          ? activeAction.input
                                          : undefined,
                                    })
                                  }
                                  className={`px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1 ${
                                    activeAction.mode === "REJECT"
                                      ? "bg-rose-600 hover:bg-rose-500"
                                      : activeAction.mode === "MARK_INITIATED" || activeAction.mode === "FLAG_EXCEPTION"
                                      ? "bg-amber-600 hover:bg-amber-500"
                                      : "bg-emerald-600 hover:bg-emerald-500"
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveAction(null)}
                                  className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}

                    {expandedAuditId === w.id && (
                      <tr key={`${w.id}-audit`} className="bg-slate-900 text-slate-200">
                        <td colSpan={6} className="px-5 py-4">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                            Immutable Financial Audit Trail — #{w.id}
                          </div>
                          {(!w.auditHistory || w.auditHistory.length === 0) ? (
                            <div className="text-xs text-slate-400">No audit entries recorded.</div>
                          ) : (
                            <div className="space-y-1.5 font-mono text-[11px]">
                              {w.auditHistory.map((log) => (
                                <div key={log.id} className="flex flex-wrap gap-3 border-b border-slate-800 pb-1">
                                  <span className="text-emerald-400 font-bold">{log.action}</span>
                                  <span className="text-slate-400">by {log.actor}</span>
                                  <span className="text-slate-500">
                                    {new Date(log.createdAt).toLocaleString("en-IN")}
                                  </span>
                                  {log.metadata && (
                                    <span className="text-slate-300 truncate max-w-xl">
                                      {log.metadata}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
