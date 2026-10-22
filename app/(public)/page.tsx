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

const featuredStrategies = [
  {
    id: "strat-1",
    title: "CPR Intraday Bounce & Virgin CPR Scalp",
    slug: "cpr-intraday-bounce",
    category: "Intraday Index",
    timeframe: "5m / 15m",
    winRate: "72%",
    riskReward: "1 : 2.2",
    market: "Nifty & Bank Nifty",
    difficulty: "Beginner" as const,
    indicatorBadge: "Pivot Points & 20 EMA",
    description: "High-probability intraday mean-reversion setup off virgin Central Pivot Range and 20 EMA confluence.",
    rules: [
      "Check Daily CPR width: Narrow CPR denotes directional expansion.",
      "Wait for 5m candle closing back inside the CPR boundary.",
      "Target opposite CPR boundary or R1/S1 with defined risk.",
    ],
  },
  {
    id: "strat-2",
    title: "Smart Money Liquidity Sweep & Fair Value Gap",
    slug: "smart-money-liquidity-sweep",
    category: "Price Action",
    timeframe: "15m",
    winRate: "69%",
    riskReward: "1 : 3.0",
    market: "Index & Liquid Stocks",
    difficulty: "Advanced" as const,
    indicatorBadge: "Order Flow & FVG",
    description: "Enter alongside institutional liquidity sweeps that trap retail breakout buyers above previous day highs.",
    rules: [
      "Identify liquidity pool above swing highs or equal highs.",
      "Observe rapid wick sweep that promptly closes back inside previous range.",
      "Enter on retest of 15m Fair Value Gap targeting opposite liquidity.",
    ],
  },
  {
    id: "strat-3",
    title: "9:20 AM Bank Nifty Delta-Neutral Hedged Straddle",
    slug: "920-bank-nifty-straddle",
    category: "Options Selling",
    timeframe: "Intraday",
    winRate: "75%",
    riskReward: "1 : 1.6",
    market: "Bank Nifty Options",
    difficulty: "Intermediate" as const,
    indicatorBadge: "Theta Decay System",
    description: "Captures morning Implied Volatility crush and intraday Theta decay with algorithmic stop-loss protection.",
    rules: [
      "Execute at 09:20 AM: Sell 1 ATM CE and 1 ATM PE.",
      "Place individual stop-loss at 25% of entry premium.",
      "Trail the winning leg or close by 3:15 PM.",
    ],
  },
];

// Mock/Featured items for homepage display (with fallback data if DB empty)
const featuredEbooks = [
  {
    id: "eb-1",
    title: "Mastering Price Action Trading in Indian Markets",
    slug: "mastering-price-action-trading",
    shortDescription: "Understand pure chart patterns, liquidity sweeps, institutional order blocks, and key breakout strategies for Nifty and Bank Nifty.",
    price: 499,
    category: { name: "Price Action", slug: "price-action" },
    featured: true,
    chapterCount: 10,
  },
  {
    id: "eb-2",
    title: "The Ultimate Guide to Options Greeks & Strategies",
    slug: "options-greeks-strategies",
    shortDescription: "Decode Delta, Gamma, Theta, and Vega. Master high-probability non-directional option selling and hedging setups.",
    price: 699,
    category: { name: "Options Trading", slug: "options-trading" },
    featured: true,
    chapterCount: 12,
  },
  {
    id: "eb-3",
    title: "Risk Management & The Disciplined Trader's Mindset",
    slug: "risk-management-mindset",
    shortDescription: "Eliminate emotional revenge trading, calculate exact position sizes, protect capital, and build sustainable trading habits.",
    price: 399,
    category: { name: "Psychology", slug: "psychology" },
    featured: false,
    chapterCount: 8,
  },
];

const featuredCourses = [
  {
    id: "cs-1",
    title: "Complete Stock Market & Price Action Masterclass",
    slug: "complete-stock-market-masterclass",
    shortDescription: "From basic candlestick analysis to advanced multi-timeframe swing trading. Step-by-step video curriculum with live market chart breakdowns.",
    price: 2499,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: true,
    lessonCount: 24,
    duration: "12.5 hrs",
  },
  {
    id: "cs-2",
    title: "Bank Nifty & Nifty Intraday Options Playbook",
    slug: "bank-nifty-options-playbook",
    shortDescription: "Actionable intraday scalp setups, open interest analysis, CPR pivots, and strike price selection for index options trading.",
    price: 2999,
    category: { name: "Options Trading", slug: "options-trading" },
    featured: true,
    lessonCount: 18,
    duration: "9.0 hrs",
  },
];

export default function HomePage() {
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
              <Link
                href="/courses"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm sm:text-base border border-slate-700 transition-all hover:scale-105"
              >
                <GraduationCap className="w-4 h-4" /> Explore Courses
              </Link>
              <Link
                href="/strategies"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 hover:text-white font-semibold text-sm sm:text-base border border-indigo-500/40 transition-all hover:scale-105"
              >
                <TrendingUp className="w-4 h-4 text-indigo-400" /> Trading Strategies
              </Link>
            </div>

            {/* Trust Points */}
            <div className="mt-12 pt-8 border-t border-slate-800/80 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-center">
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-lg sm:text-xl font-black text-white tracking-tight whitespace-nowrap">Step-by-Step</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Beginner Friendly</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-lg sm:text-xl font-black text-emerald-400 tracking-tight whitespace-nowrap">100%</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Practical Frameworks</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-lg sm:text-xl font-black text-cyan-400 tracking-tight whitespace-nowrap">Instant</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Lifetime Access</div>
              </div>
              <div className="p-3 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 flex flex-col items-center justify-center min-h-[84px]">
                <div className="text-lg sm:text-xl font-black text-amber-400 tracking-tight whitespace-nowrap">Risk-First</div>
                <div className="text-xs text-slate-400 font-medium mt-1">Disciplined Setups</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Referral Teaser Banner */}
      <section className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white py-8 px-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white shrink-0 border border-white/20">
              <Wallet className="w-7 h-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider mb-1">
                <Flame className="w-3.5 h-3.5 text-amber-300" /> High-Reward Referral Program
              </div>
              <h3 className="text-xl sm:text-2xl font-bold">
                Earn ₹100 – ₹200 on every friend you invite!
              </h3>
              <p className="text-sm text-emerald-100">
                Share your unique code. When they buy their first eBook or Course, earnings credit to your wallet for instant UPI withdrawal.
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-emerald-900 font-bold hover:bg-emerald-50 transition-colors shadow-md"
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {featuredEbooks.map((ebook) => (
              <EbookCard key={ebook.id} {...ebook} />
            ))}
          </div>
        </div>
      </section>

      {/* Featured Courses Section */}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {featuredCourses.map((course) => (
              <CourseCard key={course.id} {...course} />
            ))}
          </div>
        </div>
      </section>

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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {featuredStrategies.map((strat) => (
              <StrategyCard key={strat.id} {...strat} />
            ))}
          </div>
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
                When your friend registers using your link and purchases their first eligible trading eBook or course, your reward triggers automatically.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm relative">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center mb-6 text-base">
                3
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Withdraw to UPI</h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Reach the minimum balance (₹500) and request a payout directly to any valid Indian UPI ID (Google Pay, PhonePe, Paytm).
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
                How do I access my purchased eBooks and courses?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Immediately after completing payment via our secure Stripe checkout, your products are automatically unlocked in your personal TradeGin Library. You can read eBooks directly in your web browser and stream video masterclasses on any device.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <h4 className="text-base font-bold text-slate-900 mb-2">
                How do referral rewards and UPI withdrawals work?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                For every new user who signs up with your link and buys their first product, you receive ₹100 for an eBook or ₹200 for a Course. Once your wallet reaches ₹500, enter your UPI ID in the Withdrawals tab. Payouts are verified and processed promptly.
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
                Can I download the eBooks offline?
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Yes, our eBooks can be read online through our custom distraction-free web reader, and authenticated buyers can also download digital PDF versions for offline study.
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
