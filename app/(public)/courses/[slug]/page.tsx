"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  GraduationCap,
  Star,
  CheckCircle2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Lock,
  ChevronRight,
  PlayCircle,
  Clock,
  Video,
  Award,
  Wallet,
  Sparkles,
  Layers,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { processRazorpayCheckout } from "@/lib/razorpay-client";

const courseDatabase: Record<string, any> = {
  "complete-stock-market-masterclass": {
    id: "cs-1",
    title: "Complete Stock Market & Price Action Masterclass",
    slug: "complete-stock-market-masterclass",
    shortDescription: "From basic candlestick analysis to advanced multi-timeframe swing trading. Step-by-step video curriculum with live market chart breakdowns.",
    description: `A master-level curriculum engineered for ambitious traders wanting to build a reproducible, high-expectancy edge in Indian markets. You will transition from basic price dynamics to multi-timeframe liquidity sweeps, institutional order blocks, and risk-optimized swing setups.`,
    price: 2499,
    originalPrice: 4999,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: true,
    rating: 4.95,
    enrolledCount: 1420,
    duration: "12.5 hrs",
    lessonsCount: 24,
    whatYouWillLearn: [
      "Deconstruct market structure: higher highs, lower lows, and true trend transitions",
      "Read pure price action without relying on confusing, lagging indicators",
      "Master institutional liquidity sweep and fair value gap setups in Nifty & Bank Nifty",
      "Formulate a complete pre-market routine with key CPR and pivot level markers",
      "Manage trade risk mathematically to ensure you never face ruinous drawdowns",
    ],
    curriculum: [
      {
        module: "Module 1: Market Foundations & Candlestick Science",
        lessons: [
          { title: "Introduction to Market Structure & Auction Theory", duration: "18 mins", isFree: true },
          { title: "Anatomy of Price Delivery: Bids, Asks, and Slippage", duration: "24 mins", isFree: true },
          { title: "Candlestick Geometry: Wicks vs Real Bodies", duration: "22 mins", isFree: false },
        ],
      },
      {
        module: "Module 2: Support, Resistance & Liquidity Mechanics",
        lessons: [
          { title: "Static vs Dynamic Levels: Why Retail Levels Break", duration: "30 mins", isFree: false },
          { title: "Identifying Institutional Liquidity Pools & Stop Runs", duration: "28 mins", isFree: false },
          { title: "Fair Value Gaps & Imbalance Zones Breakdown", duration: "35 mins", isFree: false },
        ],
      },
      {
        module: "Module 3: High-Probability Intraday Setups",
        lessons: [
          { title: "The 9:15 AM Opening Range Breakout Playbook", duration: "32 mins", isFree: false },
          { title: "CPR (Central Pivot Range) Daily Trend Predictor", duration: "27 mins", isFree: false },
          { title: "Afternoon Momentum Continuation Setups", duration: "25 mins", isFree: false },
        ],
      },
      {
        module: "Module 4: Risk Sizing & Professional Execution",
        lessons: [
          { title: "Position Sizing Matrix & 1% Capital Rule", duration: "26 mins", isFree: false },
          { title: "Trailed Stop Losses vs Fixed Target Exits", duration: "21 mins", isFree: false },
          { title: "Building Your Daily Trade Log & Performance Metrics", duration: "34 mins", isFree: false },
        ],
      },
    ],
  },
  "bank-nifty-options-playbook": {
    id: "cs-2",
    title: "Bank Nifty & Nifty Intraday Options Playbook",
    slug: "bank-nifty-options-playbook",
    shortDescription: "Actionable intraday scalp setups, open interest analysis, CPR pivots, and strike price selection for index options trading.",
    description: `Designed specifically for Indian index options traders. Learn how to capitalize on expiry volatility, decode real-time Option Chain shifts, avoid theta decay traps, and execute high-speed intraday scalps.`,
    price: 2999,
    originalPrice: 5999,
    category: { name: "Options Trading", slug: "options-trading" },
    featured: true,
    rating: 4.92,
    enrolledCount: 1108,
    duration: "9.0 hrs",
    lessonsCount: 18,
    whatYouWillLearn: [
      "Select high-delta strike prices for fast scalping on momentum surges",
      "Read real-time Option Chain OI additions and unwinding to spot big player moves",
      "Harness Bank Nifty morning volatility with defined risk spread strategies",
      "Master zero-to-hero expiry afternoon setups with controlled risk",
    ],
    curriculum: [
      {
        module: "Module 1: Index Options Architecture",
        lessons: [
          { title: "Option Chain Dynamics & Delta Behavior", duration: "25 mins", isFree: true },
          { title: "Understanding ATM vs OTM Risk-to-Reward", duration: "20 mins", isFree: false },
        ],
      },
      {
        module: "Module 2: Scalping Strategies & CPR",
        lessons: [
          { title: "1-Minute & 3-Minute Index Scalping Rules", duration: "35 mins", isFree: false },
          { title: "The Expiry Day 2:00 PM Breakout Setup", duration: "28 mins", isFree: false },
        ],
      },
    ],
  },
  "institutional-order-flow": {
    id: "cs-3",
    title: "Advanced Institutional Order Flow & Volume Profile",
    slug: "institutional-order-flow",
    shortDescription: "Track Footprint charts, Delta divergence, and Volume-at-Price to identify smart-money accumulation before explosive expansions.",
    description: `Order flow is the ultimate truth of the market. Learn how to read Footprint charts, Volume Profile nodes, and cumulative volume delta to enter alongside institutions and anticipate big momentum shifts.`,
    price: 3499,
    originalPrice: 6999,
    category: { name: "Order Flow", slug: "order-flow" },
    featured: false,
    rating: 4.96,
    enrolledCount: 780,
    duration: "11.0 hrs",
    lessonsCount: 20,
    whatYouWillLearn: [
      "Deconstruct Volume Profile: POC, Value Area High and Value Area Low",
      "Read Footprint charts to identify passive limit buyers absorption",
      "Spot aggressive market buyer exhaustion at key daily swing extremes",
      "Combine Footprint delta with VWAP bands for high-confidence scalps",
    ],
    curriculum: [
      {
        module: "Module 1: Auction Theory & Volume Distribution",
        lessons: [
          { title: "Volume Profile Essentials & POC Shifts", duration: "30 mins", isFree: true },
          { title: "Understanding Value Area Acceptance vs Rejection", duration: "25 mins", isFree: false },
        ],
      },
    ],
  },
  "systematic-trading-beginners": {
    id: "cs-4",
    title: "Algorithmic & Systematic Trading for Beginners",
    slug: "systematic-trading-beginners",
    shortDescription: "Learn how to backtest rules-based strategies in Python/TradingView, calculate drawdowns, and automate execution.",
    description: `Remove emotion from your trading by adopting quantitative, rules-based trading systems. This course covers everything from backtesting strategies to managing portfolio drawdowns.`,
    price: 2799,
    originalPrice: 5499,
    category: { name: "Algo Trading", slug: "algo-trading" },
    featured: false,
    rating: 4.9,
    enrolledCount: 650,
    duration: "8.5 hrs",
    lessonsCount: 16,
    whatYouWillLearn: [
      "Formulate robust, non-overfit entry and exit trading rules",
      "Backtest strategies across multiple years of historical tick data",
      "Calculate Sharpe ratio, maximum drawdown, and profit factor",
      "Automate trade execution alerts with webhook integrations",
    ],
    curriculum: [
      {
        module: "Module 1: Foundations of Quantitative Trading",
        lessons: [
          { title: "Introduction to Systematic Edge & Discretionary Flaws", duration: "20 mins", isFree: true },
          { title: "Core Metrics: Expectancy, Win Rate & R-Multiple", duration: "30 mins", isFree: false },
        ],
      },
    ],
  },
};

export default function CourseDetailPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [couponError, setCouponError] = useState("");
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [fetchedCourse, setFetchedCourse] = useState<any | null>(null);

  // If slug is not in static courseDatabase, fetch from admin/dev-store courses API
  useState(() => {
    if (slug && !courseDatabase[slug]) {
      fetch(`/api/courses?slug=${encodeURIComponent(slug)}`)
        .then((res) => res.json())
        .then((data) => {
          const found = data.course || (data.courses && data.courses.find((c: any) => c.slug === slug || c.id === slug));
          if (found) {
              setFetchedCourse({
                id: found.id,
                title: found.title,
                slug: found.slug,
                shortDescription: found.shortDescription,
                description: found.description || found.shortDescription,
                price: Number(found.price),
                originalPrice: Math.round(Number(found.price) * 1.5),
                category: typeof found.category === "object" ? found.category : { name: found.category || "Technical Analysis", slug: "technical-analysis" },
                featured: found.featured || false,
                rating: null,
                enrolledCount: null,
                duration: found.duration || "8.0 hrs",
                lessonsCount: found.lessonsCount || (found.lessons?.length || 12),
                whatYouWillLearn: [
                  "Professional charting frameworks and key setups",
                  "Execution rules, stop loss calculation and risk management",
                  "Complete trade plan with journal tracking",
                ],
                curriculum: [
                  {
                    module: "Module 1: Course Curriculum",
                    lessons: (found.lessons || []).map((l: any, idx: number) => ({
                      title: l.title || `Lesson ${idx + 1}`,
                      duration: l.duration || "15 mins",
                      isFree: idx === 0,
                    })),
                  },
                ],
              });
            }
          })
          .catch(() => {});
    }
  });

  const course = fetchedCourse || courseDatabase[slug] || {
    id: "cs-generic",
    title: slug ? slug.replace(/-/g, " ").toUpperCase() : "Video Course",
    slug: slug,
    shortDescription: "Comprehensive video course by TradeGin.",
    description: "Deep dive into financial trading concepts with HD video modules and practical exercises.",
    price: 2499,
    originalPrice: 4999,
    category: { name: "Trading", slug: "trading" },
    featured: false,
    rating: null,
    enrolledCount: null,
    duration: "8.0 hrs",
    lessonsCount: 15,
    whatYouWillLearn: [
      "Systematic chart analysis frameworks",
      "High probability entry and exit strategies",
      "Strict trade management and discipline",
    ],
    curriculum: [
      {
        module: "Module 1: Foundations",
        lessons: [
          { title: "Course Introduction & Setup", duration: "15 mins", isFree: true },
          { title: "Core Methodologies", duration: "25 mins", isFree: false },
        ],
      },
    ],
  };

  const finalPrice = discount ? Math.max(0, course.price - discount) : course.price;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponError("");
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode, orderAmount: course.price }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDiscount(data.discountAmount);
      } else {
        setCouponError(data.error || "Invalid coupon code");
      }
    } catch {
      if (couponCode.toUpperCase() === "TRADE200") {
        setDiscount(200);
      } else {
        setCouponError("Coupon invalid or expired");
      }
    }
  };

  const handleCheckout = async () => {
    if (!session) {
      router.push(`/login?callbackUrl=/courses/${slug}`);
      return;
    }
    setLoading(true);
    await processRazorpayCheckout({
      productId: course.id,
      productType: "COURSE",
      couponCode: discount ? couponCode : undefined,
      productTitle: course.title,
      productPrice: course.price,
      productSlug: course.slug,
      onSuccess: (redirectUrl) => {
        router.push(redirectUrl);
      },
      onError: (errMessage) => {
        alert(errMessage);
        setLoading(false);
      },
      onClose: () => {
        setLoading(false);
      },
    });
  };

  return (
    <div className="bg-slate-50 min-h-screen py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-slate-500 mb-8">
          <Link href="/" className="hover:text-slate-900">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/courses" className="hover:text-slate-900">Courses</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-900 font-medium truncate max-w-xs">{course.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Details (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-10">
            {/* Header Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                  {course.category?.name || "Masterclass"}
                </span>
                {course.rating && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-500 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100">
                    <Star className="w-3.5 h-3.5 fill-current" /> {course.rating} {course.enrolledCount ? `(${course.enrolledCount}+ students)` : ""}
                  </span>
                )}
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {course.duration}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Video className="w-3.5 h-3.5" /> {course.lessonsCount} HD Lessons
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
                {course.title}
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {course.description}
              </p>

              {/* Feature Highlights */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">1080p Streaming</div>
                    <div className="text-[11px] text-slate-500">Fast buffer-free</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Step-by-Step</div>
                    <div className="text-[11px] text-slate-500">Progress tracked</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Certificate</div>
                    <div className="text-[11px] text-slate-500">On completion</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Referral Bonus</div>
                    <div className="text-[11px] text-slate-500">Earn ₹200/referral</div>
                  </div>
                </div>
              </div>
            </div>

            {/* What You Will Learn */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                What You Will Master
              </h2>

              <div className="space-y-4">
                {course.whatYouWillLearn?.map((item: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700 text-sm sm:text-base leading-relaxed">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Curriculum Breakdown */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    Course Curriculum
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {course.curriculum?.length} Modules • {course.lessonsCount} Video Lessons • {course.duration} Total
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                {course.curriculum?.map((mod: any, mIdx: number) => (
                  <div key={mIdx} className="border border-slate-200/80 rounded-2xl overflow-hidden">
                    <div className="bg-slate-50/80 px-5 py-3.5 border-b border-slate-200/80 font-bold text-slate-900 text-sm sm:text-base flex items-center justify-between">
                      <span>{mod.module}</span>
                      <span className="text-xs font-medium text-slate-500">
                        {mod.lessons?.length} lessons
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 bg-white">
                      {mod.lessons?.map((ls: any, lIdx: number) => (
                        <div key={lIdx} className="px-5 py-3 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                          <div className="flex items-center gap-3">
                            <PlayCircle className={`w-4 h-4 ${ls.isFree ? "text-emerald-600" : "text-slate-400"}`} />
                            <span className="text-sm font-medium text-slate-800">
                              {ls.title}
                            </span>
                            {ls.isFree && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                Free Preview
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-slate-400">{ls.duration}</span>
                            {!ls.isFree && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sticky Purchase Card (Right 1 col) */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl space-y-6">
              {/* Video Mockup Area */}
              <div className="relative aspect-video w-full rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 flex flex-col justify-between overflow-hidden shadow-inner group cursor-pointer">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                    HD Video Class
                  </span>
                  <GraduationCap className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="text-center my-auto">
                  <div className="w-14 h-14 rounded-full bg-white/90 group-hover:bg-white text-indigo-600 flex items-center justify-center mx-auto shadow-lg transform group-hover:scale-110 transition-transform">
                    <PlayCircle className="w-8 h-8" />
                  </div>
                  <span className="text-xs font-semibold text-white mt-2 block">
                    Watch Free Preview
                  </span>
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm line-clamp-1">
                    {course.title}
                  </h3>
                </div>
              </div>

              {/* Price Display */}
              <div className="pt-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900">
                    ₹{finalPrice.toLocaleString("en-IN")}
                  </span>
                  {course.originalPrice && (
                    <span className="text-base text-slate-400 line-through font-medium">
                      ₹{course.originalPrice.toLocaleString("en-IN")}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold">
                    SAVE {Math.round(((course.originalPrice - finalPrice) / course.originalPrice) * 100)}%
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Full Course Pass • Lifetime access with all updates
                </p>
              </div>

              {/* Coupon Box */}
              <div className="pt-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Coupon (e.g. TRADE200)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    onClick={handleApplyCoupon}
                    type="button"
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                  >
                    Apply
                  </button>
                </div>
                {discount && (
                  <p className="text-xs text-emerald-600 font-semibold mt-1.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Coupon applied: ₹{discount} off!
                  </p>
                )}
                {couponError && (
                  <p className="text-xs text-rose-500 font-medium mt-1.5">
                    {couponError}
                  </p>
                )}
              </div>

              {/* CTA Button */}
              <button
                onClick={handleCheckout}
                disabled={loading}
                className="w-full py-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-75 text-white font-black text-base shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Enrolling...</span>
                ) : (
                  <>
                    <span>Enroll Now & Start Watching</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Referral notice */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-start gap-2.5">
                <Wallet className="w-4 h-4 text-indigo-700 mt-0.5 shrink-0" />
                <p className="text-xs text-indigo-950 leading-snug">
                  <strong>Referral Opportunity:</strong> Earn <strong>₹200</strong> in your wallet whenever someone signs up with your link and buys this course.
                </p>
              </div>

              {/* Security info */}
              <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Secure Checkout & Instant Student Access</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Access granted automatically to your TradeGin Dashboard
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
