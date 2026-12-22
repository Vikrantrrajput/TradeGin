import Link from "next/link";
import {
  TrendingUp,
  BookOpen,
  GraduationCap,
  ArrowRight,
  ShieldCheck,
  Zap,
  Users,
  Award,
  Wallet,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  BarChart3,
  Flame,
} from "lucide-react";
import { EbookCard } from "@/components/products/EbookCard";
import { CourseCard } from "@/components/products/CourseCard";
import { StrategyCard } from "@/components/products/StrategyCard";
import { MarketPulseTicker } from "@/components/layout/MarketPulseTicker";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";
import { getReferralSettings } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const coursesEnabled = isCoursesModuleEnabled();
  const { minWithdrawal, ebookAmount, commissionPercent } = await getReferralSettings();
  const formattedMinWithdrawal = `₹${minWithdrawal.toLocaleString("en-IN")}`;

  let featuredEbooks: any[] = [];
  let featuredCourses: any[] = [];
  let featuredStrategies: any[] = [];

  try {
    const [dbEbooks, dbCourses, dbStrategies] = await Promise.all([
      prisma.ebook.findMany({
        where: { active: true, featured: true },
        include: { category: true, chapters: true },
        take: 3,
        orderBy: { createdAt: "desc" },
      }),
      coursesEnabled
        ? prisma.course.findMany({
            where: { active: true, featured: true },
            include: { category: true, lessons: true },
            take: 2,
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
      prisma.strategy.findMany({
        where: { active: true, featured: true },
        take: 3,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    featuredEbooks = dbEbooks.map((b) => ({
      id: b.id,
      title: b.title,
      slug: b.slug,
      shortDescription: b.shortDescription || "",
      price: Number(b.price),
      coverImage: b.coverImage || null,
      category: {
        name: b.category?.name || "Trading Guide",
        slug: b.category?.slug || "trading-guide",
      },
      featured: true,
      chapterCount: b.chapters?.length || 0,
    }));

    featuredCourses = dbCourses.map((c) => ({
      id: c.id,
      title: c.title,
      slug: c.slug,
      shortDescription: c.shortDescription || "",
      price: Number(c.price),
      thumbnail: c.thumbnail || null,
      category: {
        name: c.category?.name || "Video Masterclass",
        slug: c.category?.slug || "video-masterclass",
      },
      featured: true,
      lessonCount: c.lessons?.length || 0,
      duration: "Self-Paced",
    }));
    featuredStrategies = dbStrategies.map((s) => ({
      id: s.id,
      title: s.title,
      slug: s.slug,
      category: s.category,
      timeframe: s.timeframe,
      winRate: s.winRate,
      riskReward: s.riskReward,
      market: s.market,
      description: s.description,
      rules: s.rules || [],
      indicatorBadge: s.indicatorBadge || "Pure Price Action",
      difficulty: s.difficulty as any,
      price: Number(s.price ?? 0),
      coverImage: s.coverImage || null,
      hasPdf: Boolean(s.fileKey),
      pages: s.pages || null,
    }));
  } catch (err) {
    console.warn("Homepage featured queries skipped:", err);
  }
  return (
    <div className="flex flex-col min-h-screen">
      {/* Real-time / Daily Market Pulse Ticker */}
      <MarketPulseTicker />

      {/* Hero Section */}
      <section className="relative pt-12 pb-16 md:pt-16 md:pb-24 overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
        {/* Glow ambient effects */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-emerald-500/15 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute top-1/3 left-1/4 w-[300px] h-[300px] bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            {/* Tagline Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs sm:text-sm font-semibold mb-6 animate-pulse">
              <Sparkles className="w-4 h-4" />
              <span>India&apos;s Next-Gen Trading Education Platform</span>
            </div>

            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.1] mb-6">
              Learn. Trade. <br />
              <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                Win.
              </span>
            </h1>

            <p className="text-lg sm:text-xl text-slate-300 font-normal leading-relaxed mb-10 max-w-2xl mx-auto">
              Master the financial markets with institutional-grade trading eBooks, comprehensive video masterclasses, proven intraday strategies, and earn passive rewards with our instant UPI referral engine.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/ebooks"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base shadow-lg shadow-emerald-500/25 transition-all hover:scale-105"
              >
                <BookOpen className="w-4 h-4" /> Browse eBooks
              </Link>
              {coursesEnabled && (
                <Link
                  href="/courses"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm sm:text-base border border-slate-700 transition-all hover:scale-105"
                >
                  <GraduationCap className="w-4 h-4" /> Explore Courses
                </Link>
              )}
              <Link
                href="/strategies"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 hover:text-white font-semibold text-sm sm:text-base border border-indigo-500/40 transition-all hover:scale-105"
              >
                <TrendingUp className="w-4 h-4 text-indigo-400" /> Trading Strategies
              </Link>
            </div>

            {/* Trust Points */}
            <div className="mt-10 sm:mt-12 pt-8 border-t border-slate-800/80 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-center">
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-base sm:text-xl font-black text-white tracking-tight">Step-by-Step</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Beginner Friendly</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-base sm:text-xl font-black text-emerald-400 tracking-tight">100%</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Practical Frameworks</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-base sm:text-xl font-black text-cyan-400 tracking-tight">Instant</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Lifetime Access</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-base sm:text-xl font-black text-amber-400 tracking-tight">Risk-First</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Disciplined Setups</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Referral Teaser Banner */}
      <section className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white py-8 px-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-stretch md:items-center justify-between gap-5 sm:gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 text-center sm:text-left">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white shrink-0 border border-white/20">
              <Wallet className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] sm:text-xs font-bold uppercase tracking-wider mb-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" /> High-Reward Referral Program
              </div>
              <h3 className="text-lg sm:text-2xl font-bold leading-snug">
                Refer Traders &amp; Earn Rewards Directly to Your Wallet!
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100 mt-1">
                Share your unique code. When they buy their first eligible {coursesEnabled ? "eBook, Strategy, or Course" : "eBook or paid Strategy"}, commissions credit to your wallet (withdraw from {formattedMinWithdrawal} via UPI).
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="w-full md:w-auto shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white text-emerald-900 font-bold hover:bg-emerald-50 transition-colors shadow-md text-sm"
          >
            Get Referral Link <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Featured eBooks Section */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
            <div>
              <span className="text-emerald-600 font-bold text-xs uppercase tracking-wider">
                Digital Guides & Manuals
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
                Bestselling Trading eBooks
              </h2>
              <p className="text-slate-600 mt-2 max-w-xl">
                Structured, fluff-free digital books written by seasoned traders. Read instantly on any device.
              </p>
            </div>
            <Link
              href="/ebooks"
              className="mt-4 md:mt-0 inline-flex items-center gap-1.5 text-emerald-600 font-bold hover:text-emerald-700 group"
            >
              View all eBooks <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {featuredEbooks.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {featuredEbooks.map((ebook) => (
                <EbookCard key={ebook.id} {...ebook} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200/80 shadow-sm max-w-xl mx-auto">
              <BookOpen className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-900 mb-1">New eBooks Coming Soon</h3>
              <p className="text-xs text-slate-500 mb-4">
                Our digital trading library is being curated with institutional price action manuals.
              </p>
              <Link
                href="/ebooks"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700"
              >
                Explore Library <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Featured Courses Section (Feature-Flagged) */}
      {coursesEnabled && (
        <section className="py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
              <div>
                <span className="text-indigo-600 font-bold text-xs uppercase tracking-wider">
                  Action-Oriented Video Classes
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
                  Comprehensive Video Courses
                </h2>
                <p className="text-slate-600 mt-2 max-w-xl">
                  HD video lessons with actionable rules, real chart case studies, and lifetime dashboard access.
                </p>
              </div>
              <Link
                href="/courses"
                className="mt-4 md:mt-0 inline-flex items-center gap-1.5 text-indigo-600 font-bold hover:text-indigo-700 group"
              >
                View all courses <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>

            {featuredCourses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {featuredCourses.map((course) => (
                  <CourseCard key={course.id} {...course} />
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 rounded-2xl p-8 sm:p-12 text-center border border-slate-200/80 shadow-sm max-w-xl mx-auto">
                <GraduationCap className="w-10 h-10 text-indigo-600 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-900 mb-1">New Courses Coming Soon</h3>
                <p className="text-xs text-slate-500 mb-4">
                  Action-oriented video curriculums are currently being prepared by veteran traders.
                </p>
                <Link
                  href="/courses"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
                >
                  Browse All Courses <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Featured Strategies Section */}
      <section className="py-20 bg-slate-900 text-white relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-emerald-500/10 blur-[140px] rounded-full pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
            <div>
              <span className="text-emerald-400 font-bold text-xs uppercase tracking-wider">
                Actionable Playbooks
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-white mt-1">
                Battle-Tested Trading Strategies
              </h2>
              <p className="text-slate-400 mt-2 max-w-xl">
                Precision trading blueprints for Nifty, Bank Nifty, and NSE Equities. Complete with verified setups, entry triggers, and strict risk parameters.
              </p>
            </div>
            <Link
              href="/strategies"
              className="mt-4 md:mt-0 inline-flex items-center gap-1.5 text-emerald-400 font-bold hover:text-emerald-300 group"
            >
              Explore all strategies <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {featuredStrategies.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {featuredStrategies.map((s) => (
                <StrategyCard
                  key={s.id}
                  id={s.id}
                  title={s.title}
                  slug={s.slug}
                  category={s.category}
                  timeframe={s.timeframe}
                  winRate={s.winRate}
                  riskReward={s.riskReward}
                  market={s.market}
                  description={s.description}
                  rules={s.rules}
                  indicatorBadge={s.indicatorBadge}
                  difficulty={s.difficulty}
                  price={s.price}
                  coverImage={s.coverImage}
                  hasPdf={s.hasPdf}
                  pages={s.pages}
                />
              ))}
            </div>
          ) : (
            <div className="bg-slate-800/80 rounded-2xl p-8 sm:p-12 text-center border border-slate-700/80 max-w-xl mx-auto">
              <TrendingUp className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-white mb-1">Trading Strategies Coming Soon</h3>
              <p className="text-xs text-slate-400 mb-4">
                Rule-based trading frameworks and execution checklists will be published shortly.
              </p>
              <Link
                href="/strategies"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300"
              >
                Learn More <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4 Pillars of Success */}
      <section className="py-20 bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-emerald-400 font-bold text-xs uppercase tracking-wider">
              The TradeGin Methodology
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mt-2">
              Built on 4 Foundations of Market Mastery
            </h2>
            <p className="text-slate-400 mt-3">
              We cut through the noise of indicators and get straight to what moves price and protects capital.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700/60 hover:border-emerald-500/50 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
                <BarChart3 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold mb-2">Price Action & Structure</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Read candlestick psychology, liquidity pools, supply & demand zones without relying on lagging signals.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700/60 hover:border-emerald-500/50 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold mb-2">Options Trading & Greeks</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Harness time decay, implied volatility spikes, and structured multi-leg option strategies for index trading.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700/60 hover:border-emerald-500/50 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center mb-4">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold mb-2">Capital Preservation</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Strict risk-to-reward ratios, portfolio allocation sizing, and mathematical probability frameworks.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700/60 hover:border-emerald-500/50 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
                <Award className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold mb-2">Trading Psychology</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Overcome FOMO, overtrading, and fear of loss. Build the psychological resilience of professional traders.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How the Referral System Works */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-emerald-600 font-bold text-xs uppercase tracking-wider">
              Seamless Earnings
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
              How the TradeGin Referral Engine Works
            </h2>
            <p className="text-slate-600 mt-2">
              Empowering our community to grow together with transparent ledger rewards.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm relative">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center mb-6 text-base">
                1
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Sign Up & Copy Code</h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Create your free TradeGin account in 30 seconds. Your personalized referral link and promo code are instantly generated.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm relative">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center mb-6 text-base">
                2
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Friend Completes Order</h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                When your friend registers using your link and purchases their first eligible {coursesEnabled ? "eBook, Strategy, or Course" : "trading eBook or Strategy"}, your reward triggers automatically.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm relative">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center mb-6 text-base">
                3
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Withdraw to UPI</h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Reach the minimum balance ({formattedMinWithdrawal}) and request a payout directly to any valid Indian UPI ID (Google Pay, PhonePe, Paytm).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-20 bg-white border-t border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <span className="text-emerald-600 font-bold text-xs uppercase tracking-wider">
              Got Questions?
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <h4 className="text-base font-bold text-slate-900 mb-2">
                How do I access my purchased {coursesEnabled ? "eBooks and courses" : "eBooks and strategies"}?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Immediately after completing payment via our secure checkout, your products are automatically unlocked in your personal TradeGin Library. You can read eBooks and strategy PDFs directly inside our protected browser reader on any device.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <h4 className="text-base font-bold text-slate-900 mb-2">
                How do referral rewards and UPI withdrawals work?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                For every new user who signs up with your link and completes an eligible purchase, you earn {commissionPercent}% commission (or applicable category reward, e.g. ₹{ebookAmount.toLocaleString("en-IN")}). Once your wallet reaches {formattedMinWithdrawal}, enter your UPI ID in the Withdrawals tab. Payouts are verified and processed promptly.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <h4 className="text-base font-bold text-slate-900 mb-2">
                Is this financial advisory or a tip service?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                No. TradeGin is an educational platform. We provide market analysis concepts, technical frameworks, and risk management strategies. We do not provide SEBI-registered buy/sell recommendations or guaranteed return schemes.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <h4 className="text-base font-bold text-slate-900 mb-2">
                How are the eBooks delivered?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Our eBooks are accessed directly in your browser using our built-in protected Web Reader, optimized for clear, distraction-free reading across desktop, tablet, and mobile devices.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Box */}
      <section className="py-16 bg-gradient-to-br from-slate-950 to-slate-900 text-white text-center">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-6">
            <TrendingUp className="w-8 h-8" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-black mb-4">
            Ready to Elevate Your Trading Journey?
          </h2>
          <p className="text-slate-300 max-w-xl mx-auto mb-8 text-base sm:text-lg">
            Join thousands of traders who are mastering market structure, managing risk, and building sustainable portfolios.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-base shadow-xl shadow-emerald-500/20 transition-all hover:scale-105"
            >
              Create Free Account
            </Link>
            <Link
              href="/ebooks"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-base border border-slate-700 transition-all"
            >
              Browse Catalog
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
