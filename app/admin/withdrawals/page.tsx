"use client";

import { useState } from "react";
import { ArrowDownToLine, Check, X, Clock, ShieldCheck, AlertCircle } from "lucide-react";

export default function AdminWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState([
    {
      id: "wd-101",
      user: "Sanjay Kumar",
      email: "sanjay.k@gmail.com",
      amount: 800,
      upiId: "sanjay88@okaxis",
      requestedAt: "04 Oct 2026, 09:30 AM",
      status: "PENDING",
    },
    {
      id: "wd-102",
      user: "Meera Sen",
      email: "meera.sen@yahoo.com",
      amount: 600,
      upiId: "meera.sen@paytm",
      requestedAt: "03 Oct 2026, 05:20 PM",
      status: "PENDING",
    },
    {
      id: "wd-100",
      user: "Rahul Sharma",
      email: "rahul.s@gmail.com",
      amount: 600,
      upiId: "trader.rahul@okhdfcbank",
      requestedAt: "15 Sep 2026, 02:10 PM",
      status: "COMPLETED",
      reference: "UPI/3294829104",
    },
  ]);

  const handleApprove = (id: string) => {
    const ref = prompt("Enter bank/UPI transaction reference number:", "UPI/" + Date.now());
    if (ref) {
      setWithdrawals(
        withdrawals.map((w) => (w.id === id ? { ...w, status: "COMPLETED", reference: ref } : w))
      );
      alert(`Withdrawal ${id} marked COMPLETED with reference ${ref}`);
    }
  };

  const handleReject = (id: string) => {
    const reason = prompt("Enter reason for rejection (this will refund user's ledger):", "Invalid UPI ID");
    if (reason) {
      setWithdrawals(withdrawals.map((w) => (w.id === id ? { ...w, status: "REJECTED" } : w)));
      alert(`Withdrawal ${id} REJECTED. Funds credited back to user wallet.`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          UPI Withdrawal Queue
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Review, approve, and settle affiliate referral reward payouts directly to bank UPI accounts.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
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
                    {w.status === "PENDING" ? (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleApprove(w.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve & Pay
                        </button>
                        <button
                          onClick={() => handleReject(w.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-600 text-xs font-bold transition-colors flex items-center gap-1"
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
      </div>
    </div>
  );
}
