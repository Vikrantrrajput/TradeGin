"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Send,
  Info,
} from "lucide-react";

interface WithdrawalRecord {
  id: string;
  date: string;
  amount: string;
  upiId: string;
  status: string;
  reference?: string;
  completedAt?: string;
}

function formatInr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function WithdrawalsPage() {
  const [balance, setBalance] = useState(0);
  const [earnedTotal, setEarnedTotal] = useState(0);
  const [deficit, setDeficit] = useState(0);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [completedTotal, setCompletedTotal] = useState(0);
  const [remainingToBePaid, setRemainingToBePaid] = useState(0);
  const [minThreshold, setMinThreshold] = useState(500);
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(false);

  const [amount, setAmount] = useState<number | "">("");
  const [upiId, setUpiId] = useState("");
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);

  const applyWithdrawalPayload = useCallback(
    (data: {
      balance?: number;
      earnedTotal?: number;
      deficit?: number;
      pendingTotal?: number;
      withdrawalInProgress?: number;
      completedTotal?: number;
      totalPaid?: number;
      remainingToBePaid?: number;
      withdrawalsEnabled?: boolean;
      minWithdrawal?: number;
      withdrawals?: Array<{
        id: string;
        requestedAt: string;
        completedAt?: string | null;
        amount: number;
        upiId: string;
        status: string;
        reference?: string | null;
      }>;
    }) => {
      if (typeof data.balance === "number" && Number.isFinite(data.balance)) {
        setBalance(data.balance);
      }
      if (typeof data.earnedTotal === "number" && Number.isFinite(data.earnedTotal)) {
        setEarnedTotal(data.earnedTotal);
      }
      if (typeof data.deficit === "number" && Number.isFinite(data.deficit)) {
        setDeficit(data.deficit);
      }
      const inProgress =
        typeof data.withdrawalInProgress === "number" && Number.isFinite(data.withdrawalInProgress)
          ? data.withdrawalInProgress
          : data.pendingTotal;
      if (typeof inProgress === "number" && Number.isFinite(inProgress)) {
        setPendingTotal(inProgress);
      }
      const paid =
        typeof data.totalPaid === "number" && Number.isFinite(data.totalPaid)
          ? data.totalPaid
          : data.completedTotal;
      if (typeof paid === "number" && Number.isFinite(paid)) {
        setCompletedTotal(paid);
      }
      if (typeof data.remainingToBePaid === "number" && Number.isFinite(data.remainingToBePaid)) {
        setRemainingToBePaid(data.remainingToBePaid);
      }
      setWithdrawalsEnabled(data.withdrawalsEnabled === true);

      if (typeof data.minWithdrawal === "number" && Number.isFinite(data.minWithdrawal)) {
        setMinThreshold(data.minWithdrawal);
      }

      if (Array.isArray(data.withdrawals)) {
        setWithdrawals(
          data.withdrawals.map((w) => ({
            id: w.id,
            date: new Date(w.requestedAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }),
            amount: `₹${w.amount}`,
            upiId: w.upiId,
            status: w.status,
            completedAt: w.completedAt
              ? new Date(w.completedAt).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : undefined,
            reference:
              w.reference ||
              (w.status === "APPROVED"
                ? "Approved — Awaiting UTR"
                : w.status === "PROCESSING"
                ? "Payout Initiated — Settlement Verification in Progress"
                : w.status === "REJECTED"
                ? "Rejected — Funds Released"
                : "Pending Admin Review"),
          }))
        );
      }
    },
    []
  );

  const loadWithdrawalData = async () => {
    try {
      const res = await fetch("/api/withdrawals", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load withdrawal data.");
      }
      const data = await res.json();
      applyWithdrawalPayload(data);
    } catch (err) {
      console.error("Failed to load withdrawal data:", err);
      setError("Unable to load your withdrawal details. Please refresh the page.");
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/withdrawals", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load withdrawal data.");
        return res.json();
      })
      .then((data) => {
        if (active) applyWithdrawalPayload(data);
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load withdrawal data:", err);
        setError("Unable to load your withdrawal details. Please refresh the page.");
      })
      .finally(() => {
        if (active) setPageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyWithdrawalPayload]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!withdrawalsEnabled) {
      setError("Withdrawals coming soon. Stay tuned!");
      return;
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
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
    const cleanUpi = upiId.trim().toLowerCase();
    if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(cleanUpi)) {
      setError("Please enter a valid Indian UPI ID (e.g. yourname@okhdfcbank).");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: numAmount, upiId: cleanUpi }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit withdrawal request.");
        return;
      }

      setSuccessMessage(
        data.message || "Withdrawal request submitted for administrator review."
      );
      setAmount("");
      setUpiId("");
      await loadWithdrawalData();
    } catch {
      setError("Network error while submitting withdrawal request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Referral Earnings & Payouts
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          {withdrawalsEnabled
            ? "Track your earned referral rewards, available wallet balance, and manual admin UPI payout requests."
            : "Track your accumulated referral rewards and wallet balance. Direct UPI payout disbursement will be available soon."}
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

            {/* Informational Banner */}
            {!withdrawalsEnabled ? (
              <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium flex items-start gap-3">
                <Clock className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-950">Withdrawals coming soon. Stay tuned!</p>
                  <p className="mt-1 text-amber-800 leading-relaxed">
                    Your referral earnings continue to accumulate safely in your wallet.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-bold text-emerald-950">Manual UPI Payouts Active</p>
                  <p className="mt-1 text-emerald-800 leading-relaxed">
                    Submitted requests reserve funds immediately and are manually reviewed and settled by TradeGin administrators.
                  </p>
                </div>
              </div>
            )}

            {deficit > 0 && (
              <div className="mb-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>
                  A referral reversal adjusted your net ledger by ₹{deficit}. New referral earnings will first offset this balance before new withdrawals open.
                </span>
              </div>
            )}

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
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Amount to Withdraw (in ₹)
                  </label>
                  <div className={`flex flex-wrap items-center gap-1.5 ${withdrawalsEnabled ? "" : "opacity-50"}`}>
                    <button
                      type="button"
                      disabled={!withdrawalsEnabled || balance < minThreshold}
                      onClick={() => setAmount(minThreshold)}
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 disabled:hover:bg-slate-100 text-slate-700 disabled:text-slate-400 rounded-md disabled:cursor-not-allowed"
                    >
                      ₹{minThreshold.toLocaleString("en-IN")}
                    </button>
                    <button
                      type="button"
                      disabled={!withdrawalsEnabled || balance < minThreshold * 2}
                      onClick={() => setAmount(minThreshold * 2)}
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 disabled:hover:bg-slate-100 text-slate-700 disabled:text-slate-400 rounded-md disabled:cursor-not-allowed"
                    >
                      ₹{(minThreshold * 2).toLocaleString("en-IN")}
                    </button>
                    <button
                      type="button"
                      disabled={!withdrawalsEnabled || balance <= 0}
                      onClick={() => setAmount(balance)}
                      className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 disabled:hover:bg-slate-100 text-slate-700 disabled:text-slate-400 rounded-md disabled:cursor-not-allowed"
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
                    min={minThreshold}
                    step="0.01"
                    disabled={!withdrawalsEnabled || loading}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))}
                    placeholder={withdrawalsEnabled ? `Min. ₹${minThreshold}` : `Min. ₹${minThreshold} (Coming soon)`}
                    className={`w-full pl-8 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 font-bold ${
                      withdrawalsEnabled
                        ? "bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        : "bg-slate-50 text-slate-400 cursor-not-allowed"
                    }`}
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
                  disabled={!withdrawalsEnabled || loading}
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder={withdrawalsEnabled ? "yourname@okhdfcbank" : "UPI withdrawals coming soon"}
                  className={`w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 ${
                    withdrawalsEnabled
                      ? "bg-white text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      : "bg-slate-50 text-slate-400 cursor-not-allowed"
                  }`}
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  {withdrawalsEnabled
                    ? "Double-check your UPI handle carefully. Manual verification applies before payout."
                    : "Payout requests will open once the disbursement system is active."}
                </div>
              </div>

              {withdrawalsEnabled ? (
                <button
                  type="submit"
                  disabled={loading || pageLoading}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{loading ? "Submitting Request..." : "Request Manual UPI Payout"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-3.5 rounded-xl bg-slate-200 text-slate-500 font-bold text-sm cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <Clock className="w-4 h-4" />
                  <span>Withdrawals Coming Soon</span>
                </button>
              )}

              <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                <Info className="w-4 h-4 shrink-0 text-slate-400 mt-0.5" aria-hidden="true" />
                <span>
                  Please allow 2–3 days for our team to process your withdrawal and transfer the amount to your registered UPI ID.
                </span>
              </div>
            </form>
          </div>

          {/* Past Withdrawals */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-900 text-lg">Withdrawal History</h3>
            {withdrawals.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-2xl">
                <p className="text-xs text-slate-500 font-medium">
                  {withdrawalsEnabled
                    ? "No payout requests yet. Submitted manual UPI requests and verified bank UTR references will appear here."
                    : "No payout requests yet. Once withdrawals are enabled, your requests and bank UTR references will appear here."}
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
                      <th className="pb-3">Reference / Note</th>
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
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                              wd.status === "COMPLETED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : wd.status === "APPROVED"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : wd.status === "PROCESSING"
                                ? "bg-orange-50 text-orange-700 border-orange-200"
                                : wd.status === "REJECTED"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            {wd.status === "COMPLETED" ? "PAID" : wd.status}
                          </span>
                        </td>
                        <td className="py-3.5 font-mono text-[11px] text-slate-500">
                          <div>{wd.reference}</div>
                          {wd.status === "COMPLETED" && wd.completedAt && (
                            <div className="font-sans text-[10px] text-emerald-700 mt-0.5 font-semibold">
                              Settled: {wd.completedAt}
                            </div>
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

        {/* Right 1 Col: Balance & Rules */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Available Referral Balance
            </span>
            <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-2">
              {formatInr(balance)}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Total Paid:</span>
                <span className="font-bold text-emerald-600">{formatInr(completedTotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Remaining to Be Paid:</span>
                <span className="font-bold text-indigo-600">{formatInr(remainingToBePaid)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Withdrawal in Progress:</span>
                <span className="font-bold text-amber-600">{formatInr(pendingTotal)}</span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                <span>Total Net Earned:</span>
                <span className="font-bold text-slate-900">{formatInr(earnedTotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Minimum Payout:</span>
                <span className="font-bold text-slate-900">{formatInr(minThreshold)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Disbursement Mode:</span>
                <span className={`font-bold ${withdrawalsEnabled ? "text-emerald-600" : "text-amber-600"}`}>
                  {withdrawalsEnabled ? "Manual Admin UPI" : "Coming Soon"}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
              Remaining to Be Paid includes your available referral earnings plus any withdrawal requests currently in progress.
            </p>
          </div>

          <div className="bg-slate-900 text-slate-300 rounded-3xl p-6 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="w-4 h-4" /> Referral Earnings Guidelines
            </div>
            <ul className="text-xs space-y-2 text-slate-400 leading-relaxed list-disc pl-4">
              <li>Referral commissions are credited to your ledger immediately upon verified purchase.</li>
              <li>Your balance will remain safe and continue accumulating as you refer traders.</li>
              <li>
                {withdrawalsEnabled
                  ? "Approved withdrawal requests are manually transferred to your submitted UPI handle by TradeGin admins and confirmed with a bank UTR."
                  : "When payout disbursement launches, requests will be reviewed and settled to your submitted UPI handle."}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
