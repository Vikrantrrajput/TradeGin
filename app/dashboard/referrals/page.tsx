"use client";

import { useState, useEffect } from "react";
import {
  Wallet,
  Copy,
  Check,
  Share2,
  Users,
  ArrowUpRight,
  Sparkles,
  TrendingUp,
  Clock,
} from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";

interface ReferralEntry {
  id: string;
  name: string;
  email: string;
  joined: string;
  status: "REWARDED" | "PENDING" | "REVERSED" | "INELIGIBLE";
  hasPaidPurchase?: boolean;
  reward: string;
}

interface LedgerEntry {
  id: string;
  description: string;
  amount: number;
  type: string;
  date: string;
}

interface ReferralStats {
  totalEarned: number;
  availableBalance: number;
  deficit?: number;
  totalPaid?: number;
  pendingWithdrawalTotal?: number;
  withdrawalInProgress?: number;
  remainingToBePaid?: number;
  minWithdrawal?: number;
  commissionPercent?: number;
  converted: number;
  pending: number;
  total: number;
  conversionRate: number;
}

function formatInr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function ReferralsDashboardPage() {
  const { data: session } = useSession();
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [referrals, setReferrals] = useState<ReferralEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [apiReferralCode, setApiReferralCode] = useState<string>("");
  const [stats, setStats] = useState<ReferralStats>({
    totalEarned: 0,
    availableBalance: 0,
    converted: 0,
    pending: 0,
    total: 0,
    conversionRate: 0,
  });

  const referralCode =
    apiReferralCode ||
    (session?.user as { referralCode?: string } | undefined)?.referralCode ||
    "";
  const appUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://tradegin.in";
  const referralLink = referralCode ? `${appUrl}/signup?ref=${referralCode}` : "Loading referral link...";

  useEffect(() => {
    let active = true;
    async function loadReferrals() {
      try {
        const [refRes, settingsRes] = await Promise.all([
          fetch("/api/user/referrals", { cache: "no-store" }),
          fetch("/api/public/settings", { cache: "no-store" }),
        ]);
        const data = await refRes.json();
        const settingsData = settingsRes.ok ? await settingsRes.json() : null;
        const dynamicMin =
          typeof settingsData?.settings?.minWithdrawalAmount === "number"
            ? settingsData.settings.minWithdrawalAmount
            : undefined;
        if (active && data.success) {
          if (data.referralCode) setApiReferralCode(data.referralCode);
          setReferrals(data.referrals || []);
          setLedger(data.ledger || []);
          if (data.stats) {
            setStats({
              ...data.stats,
              minWithdrawal: data.stats.minWithdrawal ?? dynamicMin ?? 500,
              commissionPercent:
                data.stats.commissionPercent ??
                settingsData?.settings?.referralCommissionPercent,
            });
          }
        }
      } catch (err) {
        console.error("Failed to load referral data:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReferrals();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    if (!referralCode) return;
    const msg = encodeURIComponent(
      `Hey! Join me on TradeGin — India's best trading education platform.\nUse my referral link to sign up and get started!\n${referralLink}`
    );
    window.open(`https://wa.me/?text=${msg}`, "_blank");
  };

  const minWithdrawal = stats.minWithdrawal ?? 500;
  const needsMore = Math.max(0, minWithdrawal - stats.availableBalance);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Referral Rewards &amp; Wallet
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Share your love for trading education and earn real cash bonuses with instant UPI payouts.
        </p>
      </div>

      {/* Share Box Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 rounded-3xl p-6 sm:p-8 text-white shadow-lg space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Active Rewards Program
            </div>
            <h2 className="text-2xl font-black">Invite Peers, Earn Cash Rewards</h2>
            <p className="text-xs sm:text-sm text-emerald-100 mt-1 max-w-xl">
              Earn a flat <strong>{stats.commissionPercent ?? 10}% cash commission</strong> on every eligible referral credited straight to your wallet (minimum payout threshold ₹{minWithdrawal.toLocaleString("en-IN")}).
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 text-center shrink-0">
            <span className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold block">
              Your Referral Code
            </span>
            <span className="text-2xl font-black font-mono tracking-widest text-white mt-0.5 block">
              {referralCode || "------"}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <div className="flex-1 w-full flex items-center justify-between bg-slate-950/70 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-xs font-mono text-white overflow-hidden">
            <span className="truncate mr-2">{referralLink}</span>
            <button
              onClick={handleCopy}
              disabled={!referralCode}
              className="p-1 hover:text-emerald-400 disabled:opacity-50 shrink-0 transition-colors"
              title="Copy referral link"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={handleShareWhatsApp}
            disabled={!referralCode}
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white text-emerald-950 text-xs font-bold hover:bg-emerald-50 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shrink-0 shadow-sm"
          >
            <Share2 className="w-4 h-4" /> Share on WhatsApp
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Total Earned
          </span>
          <div className="text-3xl font-black text-slate-900 mt-2">
            {loading ? <span className="animate-pulse bg-slate-200 rounded w-20 h-8 block" /> : `₹${stats.totalEarned}`}
          </div>
          <div className="text-xs text-slate-500 mt-1">All-time referral rewards</div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" /> Available Wallet
          </span>
          <div className="text-3xl font-black text-emerald-600 mt-2">
            {loading ? <span className="animate-pulse bg-slate-200 rounded w-20 h-8 block" /> : `₹${stats.availableBalance}`}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {needsMore > 0
              ? `₹${needsMore} more needed to withdraw (min ₹${minWithdrawal})`
              : "Ready to withdraw!"}
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Conversions
            </span>
            <div className="text-3xl font-black text-slate-900 mt-2">
              {loading ? <span className="animate-pulse bg-slate-200 rounded w-20 h-8 block" /> : `${stats.converted} of ${stats.total}`}
            </div>
            <div className="text-xs text-slate-500 mt-1">{stats.conversionRate}% conversion rate</div>
          </div>
          <Link
            href="/dashboard/withdrawals"
            className="mt-3 text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
          >
            Go to UPI Withdrawals <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Withdrawal Payout Summary */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
              Payout Status Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Remaining to Be Paid includes your available referral earnings plus any withdrawal requests currently in progress.
            </p>
          </div>
          <Link
            href="/dashboard/withdrawals"
            className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1 shrink-0"
          >
            View Withdrawal History <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Paid
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {loading ? <span className="animate-pulse bg-emerald-200/70 rounded w-16 h-7 block" /> : formatInr(stats.totalPaid ?? 0)}
            </div>
            <div className="text-[11px] text-emerald-800/80 mt-0.5">Settled to your UPI</div>
          </div>

          <div className="rounded-2xl bg-indigo-50/60 border border-indigo-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Remaining to Be Paid
            </div>
            <div className="text-2xl font-black text-indigo-700 mt-1">
              {loading ? <span className="animate-pulse bg-indigo-200/70 rounded w-16 h-7 block" /> : formatInr(stats.remainingToBePaid ?? stats.availableBalance)}
            </div>
            <div className="text-[11px] text-indigo-900/75 mt-0.5">Available balance + requests in progress</div>
          </div>

          <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Withdrawal in Progress
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1">
              {loading ? <span className="animate-pulse bg-amber-200/70 rounded w-16 h-7 block" /> : formatInr(stats.withdrawalInProgress ?? stats.pendingWithdrawalTotal ?? 0)}
            </div>
            <div className="text-[11px] text-amber-900/75 mt-0.5">Requested &amp; reserved for payout</div>
          </div>
        </div>
      </div>

      {/* Referred Friends Table */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-slate-900 text-lg">Referred Friends</h3>
          <span className="text-xs text-slate-500 font-semibold">{referrals.length} Total Registered</span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : referrals.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-2xl">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-medium">No referrals yet. Share your link to start earning!</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3">User</th>
                  <th className="pb-3">Joined Date</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.map((friend, idx) => (
                  <tr key={friend.id || idx} className="hover:bg-slate-50/50">
                    <td className="py-3.5 font-bold text-slate-900">
                      <div>{friend.name}</div>
                      <div className="text-[11px] font-normal text-slate-400">{friend.email}</div>
                    </td>
                    <td className="py-3.5 text-slate-600">{friend.joined}</td>
                    <td className="py-3.5">
                      {friend.status === "REWARDED" ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-100">
                          Reward Credited
                        </span>
                      ) : friend.status === "REVERSED" ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold border border-rose-100">
                          Reward Reversed
                        </span>
                      ) : friend.status === "INELIGIBLE" ? (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold border border-slate-200">
                          Ineligible Purchase
                        </span>
                      ) : friend.hasPaidPurchase ? (
                        <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-100">
                          <Clock className="w-3 h-3 inline mr-0.5" />Processing Reward
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-100">
                          <Clock className="w-3 h-3 inline mr-0.5" />Pending Purchase
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 text-right font-black text-slate-900">{friend.reward}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Earnings Ledger */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-lg mb-2">Earnings Ledger</h3>
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-xl" />)}
          </div>
        ) : ledger.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-2xl">
            <p className="text-xs text-slate-500 font-medium">No earnings ledger entries yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {ledger.map((entry) => (
              <div key={entry.id} className="py-3.5 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm">{entry.description}</h4>
                  <span className="text-[11px] text-slate-400">{entry.date}</span>
                </div>
                <div className="text-right">
                  <span className={`font-black text-sm sm:text-base ${entry.amount >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {entry.amount >= 0 ? "+" : ""}₹{Math.abs(entry.amount)}
                  </span>
                  <div className="text-[10px] text-slate-400 font-semibold">
                    {entry.type.replace(/_/g, " ")}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
