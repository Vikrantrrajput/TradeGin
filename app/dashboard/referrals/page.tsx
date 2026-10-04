"use client";

import { useState } from "react";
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
  ArrowDownToLine,
  HelpCircle,
} from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";

export default function ReferralsDashboardPage() {
  const { data: session } = useSession();
  const [copied, setCopied] = useState(false);

  const referralCode = session?.user?.referralCode || "TG7F9A2";
  const referralLink = `${typeof window !== "undefined" ? window.location.origin : "https://tradegin.in"}/signup?ref=${referralCode}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Master price action and options trading with TradeGin! Sign up using my referral link: ${referralLink}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  // Sample referral ledger
  const ledgerEntries = [
    {
      id: "led-1",
      date: "02 Oct 2026",
      type: "CREDIT",
      description: "Referral reward from Rahul S.'s first eBook purchase",
      amount: "+₹100",
      status: "COMPLETED",
    },
    {
      id: "led-2",
      date: "28 Sep 2026",
      type: "CREDIT",
      description: "Referral reward from Priya M.'s Course enrollment",
      amount: "+₹200",
      status: "COMPLETED",
    },
    {
      id: "led-3",
      date: "20 Sep 2026",
      type: "CREDIT",
      description: "Referral reward from Amit K.'s eBook purchase",
      amount: "+₹100",
      status: "COMPLETED",
    },
  ];

  const friendsReferred = [
    { name: "Rahul S.", email: "rahul.s***@gmail.com", joined: "02 Oct 2026", status: "REWARDED", reward: "₹100" },
    { name: "Priya M.", email: "priya.m***@outlook.com", joined: "28 Sep 2026", status: "REWARDED", reward: "₹200" },
    { name: "Amit K.", email: "amit.k***@gmail.com", joined: "20 Sep 2026", status: "REWARDED", reward: "₹100" },
    { name: "Suresh P.", email: "suresh.p***@yahoo.com", joined: "04 Oct 2026", status: "PENDING", reward: "Pending purchase" },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Referral Rewards & Wallet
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
              Earn <strong>₹100</strong> when a friend buys their first eBook, or <strong>₹200</strong> when they enroll in a Course.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 text-center shrink-0">
            <span className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold block">
              Your Referral Code
            </span>
            <span className="text-2xl font-black font-mono tracking-widest text-white mt-0.5 block">
              {referralCode}
            </span>
          </div>
        </div>

        {/* Link bar */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <div className="flex-1 w-full flex items-center justify-between bg-slate-950/70 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-xs font-mono text-white overflow-hidden">
            <span className="truncate mr-2">{referralLink}</span>
            <button
              onClick={handleCopy}
              className="p-1 hover:text-emerald-400 shrink-0 transition-colors"
              title="Copy referral link"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={handleShareWhatsApp}
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white text-emerald-950 text-xs font-bold hover:bg-emerald-50 transition-colors flex items-center justify-center gap-2 shrink-0 shadow-sm"
          >
            <Share2 className="w-4 h-4" /> Share on WhatsApp
          </button>
        </div>
      </div>

      {/* Referral Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Total Earned
          </span>
          <div className="text-3xl font-black text-slate-900 mt-2">₹400</div>
          <div className="text-xs text-slate-500 mt-1">All-time referral rewards</div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Available Wallet
          </span>
          <div className="text-3xl font-black text-emerald-600 mt-2">₹400</div>
          <div className="text-xs text-slate-500 mt-1">₹100 more needed to withdraw (min ₹500)</div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Conversions
            </span>
            <div className="text-3xl font-black text-slate-900 mt-2">3 of 4</div>
            <div className="text-xs text-slate-500 mt-1">75% conversion rate</div>
          </div>
          <Link
            href="/dashboard/withdrawals"
            className="mt-3 text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
          >
            Go to UPI Withdrawals <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Friends Invited Table */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-slate-900 text-lg">Referred Friends</h3>
          <span className="text-xs text-slate-500 font-semibold">
            {friendsReferred.length} Total Registered
          </span>
        </div>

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
              {friendsReferred.map((friend, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50">
                  <td className="py-3.5 font-bold text-slate-900">
                    <div>{friend.name}</div>
                    <div className="text-[11px] font-normal text-slate-400">{friend.email}</div>
                  </td>
                  <td className="py-3.5 text-slate-600">{friend.joined}</td>
                  <td className="py-3.5">
                    {friend.status === "REWARDED" ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-100">
                        Rewarded
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-100">
                        Pending Purchase
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 text-right font-black text-slate-900">
                    {friend.reward}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ledger History */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-lg mb-2">Earnings Ledger</h3>
        <div className="divide-y divide-slate-100">
          {ledgerEntries.map((entry) => (
            <div key={entry.id} className="py-3.5 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                  {entry.description}
                </h4>
                <span className="text-[11px] text-slate-400">{entry.date}</span>
              </div>
              <div className="text-right">
                <span className="font-black text-emerald-600 text-sm sm:text-base">
                  {entry.amount}
                </span>
                <div className="text-[10px] text-slate-400 font-semibold">Ledger Credit</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
