"use client";

import { useState, useEffect } from "react";
import { ArrowDownToLine, Check, X, Clock, ShieldCheck, AlertCircle, RefreshCw } from "lucide-react";

interface WithdrawalItem {
  id: string;
  user: string;
  email: string;
  amount: number;
  upiId: string;
  requestedAt: string;
  status: "PENDING" | "APPROVED" | "PROCESSING" | "COMPLETED" | "REJECTED";
  reference?: string;
}

export default function AdminWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const loadWithdrawals = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/withdrawals");
      if (res.ok) {
        const data = await res.json();
        setWithdrawals(data.withdrawals || []);
      }
    } catch (err) {
      console.error("Failed to load withdrawals:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWithdrawals();
  }, []);

  const handleApprove = async (id: string) => {
    const ref = prompt("Enter bank/UPI transaction reference number (e.g. UTR / UPI Ref):", "UPI/" + Date.now());
    if (!ref) return;

    try {
      setActionLoading(id);
      const res = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawalId: id,
          action: "APPROVE",
          reference: ref,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to approve withdrawal");
        return;
      }

      setWithdrawals((prev) =>
        prev.map((w) => (w.id === id ? { ...w, status: "COMPLETED", reference: ref } : w))
      );
      alert(`Withdrawal ${id} marked COMPLETED with reference ${ref}`);
    } catch {
      alert("Error approving withdrawal");
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Enter reason for rejection (funds will be credited back to user wallet):", "Invalid UPI ID / Account unreachable");
    if (!reason) return;

    try {
      setActionLoading(id);
      const res = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawalId: id,
          action: "REJECT",
          reason,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to reject withdrawal");
        return;
      }

      setWithdrawals((prev) =>
        prev.map((w) => (w.id === id ? { ...w, status: "REJECTED", reference: reason } : w))
      );
      alert(`Withdrawal ${id} REJECTED. Funds credited back to user wallet.`);
    } catch {
      alert("Error rejecting withdrawal");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            UPI Withdrawal Queue
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Review, approve, and settle affiliate referral reward payouts directly to bank UPI accounts.
          </p>
        </div>
        <button
          onClick={loadWithdrawals}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Queue
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            Loading withdrawal requests...
          </div>
        ) : withdrawals.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <Clock className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            No withdrawal requests found in the queue.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                  <th className="py-4 px-6">Request ID & Time</th>
                  <th className="py-4 px-6">User</th>
                  <th className="py-4 px-6">Amount</th>
                  <th className="py-4 px-6">Target UPI Handle</th>
                  <th className="py-4 px-6">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/50">
                    <td className="py-4 px-6">
                      <div className="font-mono font-bold text-slate-900">{w.id}</div>
                      <div className="text-[11px] text-slate-400">{w.requestedAt}</div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="font-bold text-slate-900">{w.user}</div>
                      <div className="text-[11px] text-slate-400">{w.email}</div>
                    </td>
                    <td className="py-4 px-6 font-black text-slate-900 text-sm">
                      ₹{w.amount}
                    </td>
                    <td className="py-4 px-6 font-mono text-slate-700 font-semibold">
                      {w.upiId}
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          w.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : w.status === "REJECTED"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right">
                      {w.status === "PENDING" || w.status === "PROCESSING" ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleApprove(w.id)}
                            disabled={actionLoading === w.id}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve & Pay
                          </button>
                          <button
                            onClick={() => handleReject(w.id)}
                            disabled={actionLoading === w.id}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-600 text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-mono">
                          {w.reference || "Settled"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
