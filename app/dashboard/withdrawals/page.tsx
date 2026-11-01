"use client";

import { useState, useEffect } from "react";
import {
  Wallet,
  ArrowDownToLine,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Send,
} from "lucide-react";

interface WithdrawalRecord {
  id: string;
  date: string;
  amount: string;
  upiId: string;
  status: string;
  reference?: string;
}

export default function WithdrawalsPage() {
  const [balance, setBalance] = useState(0); // Default withdrawable balance
  const [minThreshold, setMinThreshold] = useState(500);

  const [amount, setAmount] = useState<number | "">("");
  const [upiId, setUpiId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);


  useEffect(() => {
    async function loadWithdrawalData() {
      try {
        const res = await fetch("/api/withdrawals");

        if (!res.ok) {
          throw new Error("Failed to load withdrawal data.");
        }

        const data = await res.json();

        if (typeof data.balance === "number" && Number.isFinite(data.balance)) {
          setBalance(data.balance);
        }

        if (
          typeof data.minWithdrawal === "number" &&
          Number.isFinite(data.minWithdrawal)
        ) {
          setMinThreshold(data.minWithdrawal);
        }

        if (Array.isArray(data.withdrawals)) {
          setWithdrawals(
            data.withdrawals.map((w: any) => ({
              id: w.id,
              date: new Date(w.requestedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
              amount: `₹${w.amount}`,
              upiId: w.upiId,
              status: w.status,
              reference: w.reference || "Pending Review",
            }))
          );
        }
      } catch (err) {
        console.error("Failed to load withdrawal data:", err);
        setError("Unable to load your withdrawal details. Please refresh the page.");
      }
    }

    loadWithdrawalData();
  }, []);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError("Please specify a valid withdrawal amount.");
      return;
    }
    if (numAmount < minThreshold) {
      setError(`Minimum withdrawal amount is ₹${minThreshold}.`);
      return;
    }
    if (numAmount > balance) {
      setError(`Insufficient available balance. Your balance is ₹${balance}.`);
      return;
    }
    if (!upiId.includes("@")) {
      setError("Please enter a valid Indian UPI ID (e.g. yourname@okhdfcbank).");
      return;
    }

    // Phase 1 Controlled Launch: Withdrawal submission is disabled.
    setError("Withdrawals will be enabled after the payout system is launched in Phase 2. Your referral earnings continue to accumulate safely.");
    return;

  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Referral Earnings & Payouts
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Track your accumulated referral rewards. Direct UPI payout disbursement will be enabled in Phase 2.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Form & Guidelines */}
        <div className="lg:col-span-2 space-y-6">
          {/* Withdrawal Form Box */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <ArrowDownToLine className="w-5 h-5 text-slate-400" />
              UPI Payout Request
            </h2>

            {/* Phase 1 Controlled Launch Informational Banner */}
            <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium flex items-start gap-3">
              <Clock className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-bold text-amber-950">Phase 1 Controlled Launch: Payout System Coming Soon</p>
                <p className="mt-1 text-amber-800 leading-relaxed">
                  Withdrawal initiation is currently disabled while the automated banking payout system is finalized for Phase 2. Your referral earnings are recorded accurately and continue to accumulate securely in your wallet.
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Amount to Withdraw (in ₹)
                  </label>
                  <div className="flex items-center gap-1.5 opacity-50">
                    <button
                      type="button"
                      disabled
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-400 rounded-md cursor-not-allowed"
                    >
                      ₹500
                    </button>
                    <button
                      type="button"
                      disabled
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-400 rounded-md cursor-not-allowed"
                    >
                      ₹1000
                    </button>
                    <button
                      type="button"
                      disabled
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-400 rounded-md cursor-not-allowed"
                    >
                      Max (₹{balance})
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    disabled
                    value={amount}
                    placeholder={`Min. ${minThreshold} (Disabled for Phase 1)`}
                    className="w-full pl-8 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 text-slate-400 font-bold cursor-not-allowed"
                  />
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Minimum withdrawal threshold: ₹{minThreshold}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Your UPI ID
                </label>
                <input
                  type="text"
                  disabled
                  value={upiId}
                  placeholder="UPI payouts will be enabled in Phase 2"
                  className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  Payout requests will open once the disbursement system is active.
                </div>
              </div>

              <button
                type="button"
                disabled
                className="w-full py-3.5 rounded-xl bg-slate-200 text-slate-500 font-bold text-sm cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Clock className="w-4 h-4" />
                <span>Withdrawals Opening in Phase 2</span>
              </button>
            </form>
          </div>

          {/* Past Withdrawals */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-900 text-lg">Withdrawal History</h3>
            {withdrawals.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-2xl">
                <p className="text-xs text-slate-500 font-medium">
                  No payout requests yet. When payout disbursement opens in Phase 2, your requests and bank UTR references will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                      <th className="pb-3">Date</th>
                      <th className="pb-3">Amount</th>
                      <th className="pb-3">Destination UPI</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {withdrawals.map((wd) => (
                      <tr key={wd.id} className="hover:bg-slate-50/50">
                        <td className="py-3.5 text-slate-600">{wd.date}</td>
                        <td className="py-3.5 font-black text-slate-900">{wd.amount}</td>
                        <td className="py-3.5 font-mono text-slate-600">{wd.upiId}</td>
                        <td className="py-3.5">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${wd.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                              : "bg-amber-50 text-amber-700 border-amber-100"
                              }`}
                          >
                            {wd.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Col: Balance & Rules */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Accumulated Referral Earnings
            </span>
            <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-2">
              ₹{balance}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Current Status:</span>
                <span className="font-bold text-amber-600">Phase 1 (Accumulating)</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Minimum Payout:</span>
                <span className="font-bold text-slate-900">₹{minThreshold}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Disbursement Launch:</span>
                <span className="font-bold text-emerald-600">Phase 2 Release</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 text-slate-300 rounded-3xl p-6 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="w-4 h-4" /> Phase 1 Referral Guidelines
            </div>
            <ul className="text-xs space-y-2 text-slate-400 leading-relaxed list-disc pl-4">
              <li>Referral commissions are credited to your ledger immediately upon verified purchase.</li>
              <li>Your balance will remain safe and continue accumulating as you refer traders.</li>
              <li>When the automated disbursement system launches in Phase 2, payouts will be processed to your registered UPI handle.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
