"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BookOpen,
  Star,
  CheckCircle2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Lock,
  ChevronRight,
  Share2,
  Award,
  Wallet,
  Clock,
  Sparkles,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { processRazorpayCheckout } from "@/lib/razorpay-client";

// Mock ebook details mapping for demo and SSR
const ebookDatabase: Record<string, any> = {
  "mastering-price-action-trading": {
    id: "eb-1",
    title: "Mastering Price Action Trading in Indian Markets",
    slug: "mastering-price-action-trading",
    shortDescription: "Understand pure chart patterns, liquidity sweeps, institutional order blocks, and key breakout strategies for Nifty and Bank Nifty.",
    description: `This comprehensive trading guide unpacks the exact mechanics behind price movements in Indian index and equity markets. Rather than relying on confusing indicators, you'll learn how to interpret the raw interaction between buyers and sellers, identify institutional footprint footprints, and execute high-risk-to-reward setups with supreme confidence.`,
    price: 499,
    originalPrice: 999,
    category: { name: "Price Action", slug: "price-action" },
    featured: true,
    rating: 4.9,
    reviewCount: 342,
    pages: 184,
    whatYouWillLearn: [
      "Master institutional order blocks, fair value gaps, and liquidity sweeps in Nifty/Bank Nifty",
      "Differentiate high-probability breakout trades from retail bull/bear traps",
      "Formulate precise trade entry triggers using multi-timeframe top-down analysis",
      "Calculate dynamic stop losses based on Average True Range and market structure",
      "Develop a mechanical trade journal that turns inconsistency into disciplined execution",
    ],
    chapters: [
      { order: 1, title: "Foundations: The Anatomy of Market Structure & Trend", pages: 18 },
      { order: 2, title: "Support, Resistance & Liquidity Run Mechanics", pages: 22 },
      { order: 3, title: "Institutional Order Blocks & Supply-Demand Dynamics", pages: 26 },
      { order: 4, title: "Candlestick Confirmation & Volume Spread Analysis", pages: 20 },
      { order: 5, title: "Intraday Opening Range Breakouts in Index Futures", pages: 24 },
      { order: 6, title: "Trap Trading: How Institutions Exploit Retail Stops", pages: 19 },
      { order: 7, title: "Position Sizing, Capital Preservation & Math of Risk", pages: 25 },
      { order: 8, title: "The Daily Pre-Market Routine of a Full-Time Trader", pages: 16 },
      { order: 9, title: "Trading Psychology: Conquering Fear and Greed", pages: 14 },
    ],
  },
  "options-greeks-strategies": {
    id: "eb-2",
    title: "The Ultimate Guide to Options Greeks & Strategies",
    slug: "options-greeks-strategies",
    shortDescription: "Decode Delta, Gamma, Theta, and Vega. Master high-probability non-directional option selling and hedging setups.",
    description: `Options trading without understanding the Greeks is like flying blind in a storm. This guide breaks down Delta, Gamma, Theta, and Vega into intuitive, actionable concepts tailored for Indian expiry trading. Learn when to buy, when to sell, and how to protect your portfolio against violent implied volatility spikes.`,
    price: 699,
    originalPrice: 1499,
    category: { name: "Options Trading", slug: "options-trading" },
    featured: true,
    rating: 4.95,
    reviewCount: 289,
    pages: 210,
    whatYouWillLearn: [
      "Master Option Greeks: Delta, Gamma, Theta, Vega and their impact on option premium",
      "Execute high-probability Iron Condors, Strangles, and Directional Ratio Spreads",
      "Implement fire-fighting adjustments for options when markets make sudden gaps",
      "Decode Open Interest (OI) analysis and Max Pain theory for expiry day trading",
      "Build disciplined margin management frameworks to avoid margin calls",
    ],
    chapters: [
      { order: 1, title: "The Options Landscape in India: Index vs Stock Options", pages: 20 },
      { order: 2, title: "Delta & Gamma: Sensitivity to Underlying Price Shifts", pages: 25 },
      { order: 3, title: "Theta: Harvesting Time Decay Profitably", pages: 22 },
      { order: 4, title: "Vega & Implied Volatility: Surviving Event Days", pages: 28 },
      { order: 5, title: "Non-Directional Strategies: Iron Condors & Jade Lizards", pages: 30 },
      { order: 6, title: "Directional Spreads: Bull Put & Bear Call Hedging", pages: 24 },
      { order: 7, title: "Live Firefighting: Adjusting Losing Option Positions", pages: 26 },
      { order: 8, title: "Weekly Expiry Playbook: Strike Selection & Scalping", pages: 25 },
    ],
  },
  "risk-management-mindset": {
    id: "eb-3",
    title: "Risk Management & The Disciplined Trader's Mindset",
    slug: "risk-management-mindset",
    shortDescription: "Eliminate emotional revenge trading, calculate exact position sizes, protect capital, and build sustainable trading habits.",
    description: `Trading success is 80% psychology and risk control. This eBook reveals mathematical sizing frameworks, ruin probabilities, and psychological tactics to remain calm and disciplined during drawdowns.`,
    price: 399,
    originalPrice: 799,
    category: { name: "Psychology", slug: "psychology" },
    featured: false,
    rating: 4.92,
    reviewCount: 198,
    pages: 160,
    whatYouWillLearn: [
      "Master the 1% and 2% risk sizing rule across intraday positions",
      "Calculate risk-of-ruin curves based on historical win-rate metrics",
      "Identify emotional triggers that lead to revenge over-trading",
      "Build a pre-market checklist that removes impulsive behavior",
    ],
    chapters: [
      { order: 1, title: "The Casino Analogy: Thinking in Probabilities", pages: 20 },
      { order: 2, title: "Position Sizing Matrix & ATR-Based Stops", pages: 25 },
      { order: 3, title: "Handling Drawdowns & Mental Capital Recovery", pages: 22 },
    ],
  },
  "technical-indicators-decoded": {
    id: "eb-4",
    title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
    slug: "technical-indicators-decoded",
    shortDescription: "Filter fakeouts and learn high-confluence indicator strategies that complement raw price action on intraday timeframes.",
    description: `Indicators should confirm price, not precede it. Learn how to combine RSI divergences, MACD histogram momentum, and exponential moving averages with pure market structure.`,
    price: 449,
    originalPrice: 899,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: false,
    rating: 4.88,
    reviewCount: 165,
    pages: 175,
    whatYouWillLearn: [
      "Read RSI hidden and regular divergence setups at major support/resistance",
      "Use EMA ribbons (9, 21, 50, 200) to gauge trend strength and pullback triggers",
      "Filter false breakout signals using volume and momentum oscillator confirmation",
    ],
    chapters: [
      { order: 1, title: "The Mechanics of Momentum Oscillators", pages: 22 },
      { order: 2, title: "RSI Divergence Masterclass", pages: 28 },
      { order: 3, title: "EMA Confluence & Dynamic Trail Stops", pages: 24 },
    ],
  },
  "swing-trading-strategies-equities": {
    id: "eb-5",
    title: "Swing Trading Strategies for Indian Equities",
    slug: "swing-trading-strategies-equities",
    shortDescription: "Identify multi-week trends, sector rotations, and stage analysis breakouts in mid-cap and large-cap NSE stocks.",
    description: `Designed for busy professionals and position traders. Learn how to capture 10% to 30% swings in Indian stocks without watching charts all day.`,
    price: 549,
    originalPrice: 1099,
    category: { name: "Swing Trading", slug: "swing-trading" },
    featured: false,
    rating: 4.93,
    reviewCount: 215,
    pages: 195,
    whatYouWillLearn: [
      "Stan Weinstein's Stage Analysis applied to Nifty 500 stocks",
      "Identify institutional accumulation before high-volume stage 2 breakouts",
      "Execute trailing stop strategies that let winning swing trades run",
    ],
    chapters: [
      { order: 1, title: "Stage Analysis & Market Cycles", pages: 25 },
      { order: 2, title: "Scanning for High Relative Strength Equities", pages: 30 },
      { order: 3, title: "Entry Tactics: Pocket Pivots & Cup with Handle", pages: 28 },
    ],
  },
  "candlestick-patterns-encyclopedia": {
    id: "eb-6",
    title: "Candlestick Patterns Encyclopedia",
    slug: "candlestick-patterns-encyclopedia",
    shortDescription: "The definitive reference manual for 40+ single, dual, and multi-candlestick reversal and continuation setups.",
    description: `Every candlestick formation categorized by win-rate, market context, and volume criteria. A must-have reference manual on every Indian trader's desk.`,
    price: 599,
    originalPrice: 1199,
    category: { name: "Price Action", slug: "price-action" },
    featured: false,
    rating: 4.97,
    reviewCount: 310,
    pages: 220,
    whatYouWillLearn: [
      "Understand the story behind pinbars, engulfing candles, and morning stars",
      "Filter out 80% of low-probability candlestick patterns using structural location",
      "Volume spread analysis confirmation for high-volume hammer wicks",
    ],
    chapters: [
      { order: 1, title: "Single-Candle Reversal Signatures", pages: 32 },
      { order: 2, title: "Dual & Multi-Candle Patterns", pages: 38 },
      { order: 3, title: "Volume Spread Analysis Rules", pages: 26 },
    ],
  },
};

export default function EbookDetailPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [couponError, setCouponError] = useState("");
  const [fetchedEbook, setFetchedEbook] = useState<any | null>(null);

  useState(() => {
    if (slug && !ebookDatabase[slug]) {
      fetch(`/api/ebooks?slug=${encodeURIComponent(slug)}`)
        .then((res) => res.json())
        .then((data) => {
          const found = data.ebook || (data.ebooks && data.ebooks.find((b: any) => b.slug === slug || b.id === slug));
          if (found) {
              setFetchedEbook({
                id: found.id,
                title: found.title,
                slug: found.slug,
                shortDescription: found.shortDescription,
                description: found.description || found.shortDescription,
                price: Number(found.price),
                originalPrice: Math.round(Number(found.price) * 1.5),
                category: typeof found.category === "object" ? found.category : { name: found.category || "Price Action", slug: "price-action" },
                featured: found.featured || false,
                rating: null,
                reviewCount: null,
                pages: found.pages || 120,
                whatYouWillLearn: found.whatYouWillLearn || [
                  "Core market fundamentals and structure",
                  "Risk-reward optimization and stop loss placement",
                  "Actionable entry patterns and exits",
                ],
                chapters: (found.chapters || []).map((ch: any, idx: number) => ({
                  order: ch.order || idx + 1,
                  title: ch.title || `Chapter ${idx + 1}`,
                  pages: 20,
                })),
              });
            }
          })
          .catch(() => {});
    }
  });

  const ebook = fetchedEbook || ebookDatabase[slug] || {
    id: "eb-generic",
    title: slug ? slug.replace(/-/g, " ").toUpperCase() : "Trading eBook",
    slug: slug,
    shortDescription: "A comprehensive trading field manual by TradeGin.",
    description: "Master essential trading methodologies with clear, step-by-step guidance and institutional chart breakdowns.",
    price: 499,
    originalPrice: 999,
    category: { name: "Trading", slug: "trading" },
    featured: false,
    rating: null,
    reviewCount: null,
    pages: 150,
    whatYouWillLearn: [
      "Core market fundamentals and structure",
      "Risk-reward optimization and stop loss placement",
      "Actionable entry patterns and exits",
    ],
    chapters: [
      { order: 1, title: "Introduction & Market Principles", pages: 20 },
      { order: 2, title: "Core Chart Analysis", pages: 30 },
      { order: 3, title: "Execution & Risk Controls", pages: 25 },
    ],
  };

  const finalPrice = discount ? Math.max(0, ebook.price - discount) : ebook.price;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponError("");
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode, orderAmount: ebook.price }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDiscount(data.discountAmount);
      } else {
        setCouponError(data.error || "Invalid coupon code");
      }
    } catch {
      // Mock discount for test coupon 'TRADE100'
      if (couponCode.toUpperCase() === "TRADE100") {
        setDiscount(100);
      } else {
        setCouponError("Coupon not valid or expired");
      }
    }
  };

  const handleCheckout = async () => {
    if (!session) {
      router.push(`/login?callbackUrl=/ebooks/${slug}`);
      return;
    }
    setLoading(true);
    await processRazorpayCheckout({
      productId: ebook.id,
      productType: "EBOOK",
      couponCode: discount ? couponCode : undefined,
      productTitle: ebook.title,
      productPrice: ebook.price,
      productSlug: ebook.slug,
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
          <Link href="/ebooks" className="hover:text-slate-900">eBooks</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-900 font-medium truncate max-w-xs">{ebook.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Details (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-10">
            {/* Header Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                  {ebook.category?.name || "eBook"}
                </span>
                {ebook.rating && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-500 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100">
                    <Star className="w-3.5 h-3.5 fill-current" /> {ebook.rating} {ebook.reviewCount ? `(${ebook.reviewCount} ratings)` : ""}
                  </span>
                )}
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" /> {ebook.pages} Pages
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
                {ebook.title}
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {ebook.description}
              </p>

              {/* Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Instant Access</div>
                    <div className="text-[11px] text-slate-500">Read in browser</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">PDF Download</div>
                    <div className="text-[11px] text-slate-500">Offline study</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Lifetime Updates</div>
                    <div className="text-[11px] text-slate-500">All revisions</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Referral Eligible</div>
                    <div className="text-[11px] text-slate-500">Earn ₹100/referral</div>
                  </div>
                </div>
              </div>
            </div>

            {/* What You Will Learn */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                What You Will Learn
              </h2>

              <div className="space-y-4">
                {ebook.whatYouWillLearn?.map((item: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700 text-sm sm:text-base leading-relaxed">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Table of Contents */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Table of Contents
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {ebook.chapters?.length} Chapters Included
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {ebook.chapters?.map((ch: any) => (
                  <div key={ch.order} className="py-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center">
                        {ch.order}
                      </span>
                      <span className="text-sm sm:text-base font-semibold text-slate-800">
                        {ch.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-400">{ch.pages} pages</span>
                      <Lock className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Checkout & Sticky Purchase Card (Right 1 col) */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl space-y-6">
              {/* Cover Mock */}
              <div className="relative aspect-[3/2] w-full rounded-2xl bg-gradient-to-br from-slate-900 to-emerald-950 p-6 flex flex-col justify-between overflow-hidden shadow-inner">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    TradeGin Certified
                  </span>
                  <BookOpen className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-white font-black text-lg line-clamp-2 leading-tight">
                    {ebook.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">Digital Edition + Interactive Reader</p>
                </div>
              </div>

              {/* Price Display */}
              <div className="pt-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900">
                    ₹{finalPrice.toLocaleString("en-IN")}
                  </span>
                  {ebook.originalPrice && (
                    <span className="text-base text-slate-400 line-through font-medium">
                      ₹{ebook.originalPrice.toLocaleString("en-IN")}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    SAVE {Math.round(((ebook.originalPrice - finalPrice) / ebook.originalPrice) * 100)}%
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  One-time payment • Lifetime library access
                </p>
              </div>

              {/* Coupon Box */}
              <div className="pt-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter Coupon (e.g. TRADE100)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-75 text-slate-950 font-black text-base shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Processing...</span>
                ) : (
                  <>
                    <span>Buy Now & Unlock eBook</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Referral notice */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-start gap-2.5">
                <Wallet className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <p className="text-xs text-emerald-900 leading-snug">
                  <strong>Referral Bonus:</strong> Share TradeGin with friends and earn <strong>₹100</strong> direct to your UPI wallet when they purchase.
                </p>
              </div>

              {/* Security info */}
              <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>256-Bit SSL Encrypted Checkout</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Supports UPI, Credit/Debit Cards, NetBanking via Stripe
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
