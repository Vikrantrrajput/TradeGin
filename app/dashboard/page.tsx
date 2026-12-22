"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  Wallet,
  Users,
  ArrowRight,
  Copy,
  Check,
  Share2,
  Sparkles,
  ArrowUpRight,
  PlayCircle,
  TrendingUp,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { COURSES_ENABLED } from "@/lib/features";

export default function DashboardOverviewPage() {
  const { data: session } = useSession();
  const [copied, setCopied] = useState(false);

  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [minWithdrawal, setMinWithdrawal] = useState<number>(500);
  const [ebooksCount, setEbooksCount] = useState<number>(0);
  const [coursesCount, setCoursesCount] = useState<number>(0);
  const [strategiesCount, setStrategiesCount] = useState<number>(0);
  const [referralsConverted, setReferralsConverted] = useState<number>(0);
  const [totalRewardsEarned, setTotalRewardsEarned] = useState<number>(0);
  const [recentCourse, setRecentCourse] = useState<any>(null);
  const [recentEbook, setRecentEbook] = useState<any>(null);
  const [recentStrategy, setRecentStrategy] = useState<any>(null);

  useEffect(() => {
    async function loadWalletBalance() {
      try {
        const res = await fetch("/api/user/referrals", { cache: "no-store" });

        if (!res.ok) {
          throw new Error("Failed to load wallet balance");
        }

        const data = await res.json();
        const balance = data?.stats?.availableBalance;
        if (typeof balance === "number" && Number.isFinite(balance)) {
          setWalletBalance(balance);
        }
        if (typeof data?.stats?.minWithdrawal === "number" && Number.isFinite(data.stats.minWithdrawal)) {
          setMinWithdrawal(data.stats.minWithdrawal);
        }
        if (typeof data?.stats?.converted === "number" && Number.isFinite(data.stats.converted)) {
          setReferralsConverted(data.stats.converted);
        }
        if (typeof data?.stats?.totalEarned === "number" && Number.isFinite(data.stats.totalEarned)) {
          setTotalRewardsEarned(data.stats.totalEarned);
        }
      } catch (error) {
        console.error("Failed to load wallet balance:", error);
      }
    }

    async function loadPublicSettings() {
      try {
        const res = await fetch("/api/public/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.settings?.minWithdrawalAmount === "number") {
            setMinWithdrawal(data.settings.minWithdrawalAmount);
          }
        }
      } catch {}
    }

    async function loadLibraryPreview() {
      try {
        const res = await fetch("/api/user/library", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const courses = Array.isArray(data?.courses) ? data.courses : [];
          const ebooks = Array.isArray(data?.ebooks) ? data.ebooks : [];
          const strategies = Array.isArray(data?.strategies) ? data.strategies : [];

          setCoursesCount(courses.length);
          setEbooksCount(ebooks.length);
          setStrategiesCount(strategies.length);

          setRecentCourse(courses.length > 0 ? courses[0] : null);
          setRecentEbook(ebooks.length > 0 ? ebooks[0] : null);
          setRecentStrategy(strategies.length > 0 ? strategies[0] : null);
        }
      } catch (err) {
        console.error("Failed to load user library preview:", err);
      }
    }

    loadWalletBalance();
    loadPublicSettings();
    loadLibraryPreview();
  }, []);


  const referralCode = session?.user?.referralCode || "";
  const referralLink = `${typeof window !== "undefined" ? window.location.origin : "https://tradegin.in"}/signup?ref=${referralCode}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Hey! I'm learning price action trading on TradeGin. Sign up with my link to get access to top trading eBooks and strategies: ${referralLink}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  return (
    <div className="space-y-8">
      {/* Top Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 rounded-3xl p-6 sm:p-8 text-white border border-slate-800 shadow-sm">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-semibold mb-3 border border-emerald-500/30">
            <Sparkles className="w-3.5 h-3.5" /> Welcome to your Trading Station
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
            Welcome back, {session?.user?.name || "Trader"}!
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Continue sharpening your market edge. Access your purchased eBooks, strategy playbooks, and referral rewards.
          </p>
        </div>
      </div>

      {/* 4 Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Wallet Balance */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Available Wallet
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              ₹{walletBalance.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Min. ₹{minWithdrawal.toLocaleString("en-IN")} for UPI payout
            </div>
          </div>
          <Link
            href="/dashboard/withdrawals"
            className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-emerald-600 flex items-center justify-between group"
          >
            <span>Withdraw funds</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* My eBooks */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              My eBooks
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {ebooksCount} {ebooksCount === 1 ? "eBook" : "eBooks"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {ebooksCount > 0 ? "Interactive web reader ready" : "No eBooks purchased yet"}
            </div>
          </div>
          <Link
            href="/dashboard/library"
            className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-blue-600 flex items-center justify-between group"
          >
            <span>Open library</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* My Strategies or Legacy Courses */}
        {COURSES_ENABLED || coursesCount > 0 ? (
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Enrolled Courses
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <GraduationCap className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {coursesCount} {coursesCount === 1 ? "Course" : "Courses"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {coursesCount > 0 ? "Self-paced video modules" : "No active course enrollments"}
              </div>
            </div>
            <Link
              href="/dashboard/library"
              className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-indigo-600 flex items-center justify-between group"
            >
              <span>Resume learning</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        ) : (
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                My Strategies
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {strategiesCount} {strategiesCount === 1 ? "Strategy" : "Strategies"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {strategiesCount > 0 ? "Protected strategy PDFs ready" : "No paid strategies unlocked yet"}
              </div>
            </div>
            <Link
              href="/dashboard/library?tab=strategies"
              className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-indigo-600 flex items-center justify-between group"
            >
              <span>Open strategies</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        )}

        {/* Total Referrals */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Referrals Converted
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {referralsConverted} {referralsConverted === 1 ? "Friend" : "Friends"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              ₹{totalRewardsEarned.toLocaleString("en-IN")} total rewards earned
            </div>
          </div>
          <Link
            href="/dashboard/referrals"
            className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-amber-600 flex items-center justify-between group"
          >
            <span>View referral ledger</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </div>

      {/* Referral Link Quick Banner */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-700 rounded-3xl p-6 sm:p-7 text-white flex flex-col lg:flex-row items-center justify-between gap-6 shadow-md">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
            Refer &amp; Earn Rewards
          </span>
          <h3 className="text-xl font-bold">Your Unique Invite Link</h3>
          <p className="text-xs text-emerald-100 max-w-lg">
            Share this link with fellow traders. When they sign up and purchase an eligible {COURSES_ENABLED ? "eBook, strategy, or course" : "eBook or strategy"}, your reward credits directly to your wallet!
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 bg-slate-900/60 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 text-xs font-mono text-white w-full sm:w-auto overflow-hidden">
            <span className="truncate max-w-[200px]">{referralLink}</span>
            <button
              onClick={handleCopy}
              className="p-1 hover:text-emerald-400 shrink-0 transition-colors"
              title="Copy Link"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={handleShareWhatsApp}
            className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-50 transition-colors flex items-center justify-center gap-1.5 shrink-0"
          >
            <Share2 className="w-4 h-4" /> Share on WhatsApp
          </button>
        </div>
      </div>

      {/* Recent Activity & Resume Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Strategies or Legacy Courses */}
        {COURSES_ENABLED || recentCourse ? (
          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-slate-900 text-base">In Progress Courses</h3>
              <Link href="/dashboard/library" className="text-xs font-semibold text-indigo-600 hover:underline">
                View All
              </Link>
            </div>

            {recentCourse ? (
              <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <PlayCircle className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-slate-900 text-sm truncate">
                    {recentCourse.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {recentCourse.category || "Video Masterclass"}
                  </p>
                </div>
                <Link
                  href={`/dashboard/courses/${recentCourse.id}`}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-indigo-600 transition-colors shrink-0"
                >
                  Resume
                </Link>
              </div>
            ) : (
              <div className="p-6 rounded-2xl border border-slate-200/80 bg-slate-50/50 text-center">
                <GraduationCap className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-500 mb-3">No in-progress courses enrolled</p>
                <Link
                  href="/courses"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                >
                  Browse Courses
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-slate-900 text-base">Your Active Strategies</h3>
              <Link href="/dashboard/library?tab=strategies" className="text-xs font-semibold text-indigo-600 hover:underline">
                View All
              </Link>
            </div>

            {recentStrategy ? (
              <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-slate-900 text-sm truncate">
                    {recentStrategy.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {recentStrategy.category || "Trading Strategy"}
                  </p>
                </div>
                <Link
                  href={`/dashboard/library/strategy/${recentStrategy.id}`}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-indigo-600 transition-colors shrink-0"
                >
                  Read PDF
                </Link>
              </div>
            ) : (
              <div className="p-6 rounded-2xl border border-slate-200/80 bg-slate-50/50 text-center">
                <TrendingUp className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-500 mb-3">No paid strategy playbooks unlocked yet</p>
                <Link
                  href="/strategies"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                >
                  Browse Strategies
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Recent eBook in Library */}
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-slate-900 text-base">Your Active eBooks</h3>
            <Link href="/dashboard/library" className="text-xs font-semibold text-emerald-600 hover:underline">
              View All
            </Link>
          </div>

          {recentEbook ? (
            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-slate-900 text-sm truncate">
                  {recentEbook.title}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {recentEbook.category || "Trading eBook"}
                </p>
              </div>
              <Link
                href={`/dashboard/library/ebook/${recentEbook.id}`}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-emerald-600 transition-colors shrink-0"
              >
                Read
              </Link>
            </div>
          ) : (
            <div className="p-6 rounded-2xl border border-slate-200/80 bg-slate-50/50 text-center">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-500 mb-3">No active eBooks in your library</p>
              <Link
                href="/ebooks"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
              >
                Browse eBooks
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
