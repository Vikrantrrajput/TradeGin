import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, GraduationCap, ChevronRight, Layers, ShieldCheck } from "lucide-react";
import { EbookCard } from "@/components/products/EbookCard";
import { CourseCard } from "@/components/products/CourseCard";

const categoryCatalog: Record<string, {
  name: string;
  tagline: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
}> = {
  "technical-analysis": {
    name: "Technical Analysis",
    tagline: "Decode Chart Formations, Indicators & Price Structures",
    description: "Explore comprehensive guides and video masterclasses covering multi-timeframe chart analysis, candlestick formations, moving average crossovers, and trend confirmation rules.",
    seoTitle: "Technical Analysis Trading Courses & eBooks | TradeGin",
    seoDescription: "Master technical analysis with curated trading eBooks and structured video masterclasses for Indian & Global equity and index markets.",
  },
  "price-action": {
    name: "Price Action",
    tagline: "Pure Candlestick Dynamics Without Lagging Indicators",
    description: "Master naked chart reading, liquidity sweeps, supply-demand zones, order blocks, and high-probability breakout executions on Nifty and Bank Nifty.",
    seoTitle: "Price Action Trading Courses & eBooks | TradeGin",
    seoDescription: "Learn pure price action trading setups, institutional market structure, and key support-resistance dynamics.",
  },
  "options-trading": {
    name: "Options Trading",
    tagline: "Derivatives, Greeks, Hedging & Systematic Selling",
    description: "Master Delta, Gamma, Theta, and Vega. Build non-directional options selling systems, iron condors, straddles, and expiry day scalping playbooks.",
    seoTitle: "Options Trading Masterclasses & Strategy Guides | TradeGin",
    seoDescription: "Comprehensive options trading curriculum for index traders. Master Option Greeks, hedging, and volatility strategies.",
  },
  "psychology": {
    name: "Risk Management & Psychology",
    tagline: "Emotional Discipline, Position Sizing & Capital Preservation",
    description: "The difference between profitable and unprofitable traders is execution discipline. Learn position sizing formulas, drawdown control, and mental models to eliminate revenge trading.",
    seoTitle: "Trading Psychology & Risk Management Courses | TradeGin",
    seoDescription: "Build a bulletproof trading mindset, master position sizing, avoid revenge trading, and preserve your capital.",
  },
  "order-flow": {
    name: "Order Flow & Volume Profile",
    tagline: "Institutional Footprint, Cumulative Delta & Market Depth",
    description: "See what happens inside every candle. Track buyer-seller aggression, absorption at key levels, and volume-at-price distributions.",
    seoTitle: "Order Flow & Volume Profile Trading | TradeGin",
    seoDescription: "Advanced institutional order flow trading guides. Track footprint charts, delta divergence, and smart money accumulation.",
  },
  "strategies": {
    name: "Trading Strategies",
    tagline: "Backtested Rule-Based Systems for Day & Swing Trading",
    description: "Systematic intraday scalping setups, momentum breakouts, mean reversion, and swing trading playbooks with verified risk-to-reward ratios.",
    seoTitle: "Systematic Trading Strategies & Systems | TradeGin",
    seoDescription: "Rule-based, backtested trading strategies for intraday and swing traders in Indian markets.",
  },
};

const allEbooks = [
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
    category: { name: "Risk Management & Psychology", slug: "psychology" },
    featured: false,
    chapterCount: 8,
  },
  {
    id: "eb-4",
    title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
    slug: "technical-indicators-decoded",
    shortDescription: "Filter fakeouts and learn high-confluence indicator strategies that complement raw price action on intraday timeframes.",
    price: 549,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: false,
    chapterCount: 9,
  },
];

const allCourses = [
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
  {
    id: "cs-3",
    title: "Advanced Institutional Order Flow & Volume Profile",
    slug: "institutional-order-flow",
    shortDescription: "Track Footprint charts, Delta divergence, and Volume-at-Price to identify smart-money accumulation before explosive expansions.",
    price: 3499,
    category: { name: "Order Flow & Volume Profile", slug: "order-flow" },
    featured: false,
    lessonCount: 20,
    duration: "11.0 hrs",
  },
  {
    id: "cs-4",
    title: "Intraday Momentum & Breakout Trading Blueprint",
    slug: "intraday-momentum-blueprint",
    shortDescription: "High-reward momentum setups for morning sessions. Learn opening range breakouts (ORB) and multi-timeframe confluence.",
    price: 1999,
    category: { name: "Trading Strategies", slug: "strategies" },
    featured: false,
    lessonCount: 16,
    duration: "8.0 hrs",
  },
];

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = categoryCatalog[slug];
  if (!category) {
    return { title: "Category Not Found | TradeGin" };
  }

  return {
    title: category.seoTitle,
    description: category.seoDescription,
    openGraph: {
      title: category.seoTitle,
      description: category.seoDescription,
      type: "website",
    },
    alternates: {
      canonical: `https://tradegin.com/categories/${slug}`,
    },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const category = categoryCatalog[slug];

  if (!category) {
    notFound();
  }

  const ebooks = allEbooks.filter(
    (eb) => eb.category?.slug === slug || (slug === "technical-analysis" && eb.category?.slug === "price-action")
  );
  const courses = allCourses.filter(
    (cs) => cs.category?.slug === slug || (slug === "technical-analysis" && cs.category?.slug === "strategies")
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      {/* Breadcrumb Navigation */}
      <div className="max-w-7xl mx-auto mb-8">
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-sm text-slate-400">
          <Link href="/" className="hover:text-emerald-400 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4 text-slate-600" />
          <Link href="/courses" className="hover:text-emerald-400 transition-colors">Categories</Link>
          <ChevronRight className="w-4 h-4 text-slate-600" />
          <span className="text-emerald-400 font-medium">{category.name}</span>
        </nav>
      </div>

      {/* Hero Header */}
      <div className="max-w-7xl mx-auto mb-16">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-wide uppercase mb-4">
          <Layers className="w-3.5 h-3.5" />
          Curated Trading Domain
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight mb-4">
          {category.name}
        </h1>
        <p className="text-xl text-emerald-300 font-medium mb-3">
          {category.tagline}
        </p>
        <p className="text-base text-slate-400 max-w-3xl leading-relaxed">
          {category.description}
        </p>

        {/* Stats Pill */}
        <div className="flex flex-wrap items-center gap-6 mt-6 pt-6 border-t border-slate-800 text-sm text-slate-300">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <span>{ebooks.length} Specialized eBooks</span>
          </div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-400" />
            <span>{courses.length} Video Masterclasses</span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Verified Practical Curriculum</span>
          </div>
        </div>
      </div>

      {/* Main Catalog Content */}
      <div className="max-w-7xl mx-auto space-y-16">
        {/* eBooks Section */}
        {ebooks.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-emerald-400" />
                  Specialized eBooks in {category.name}
                </h2>
                <p className="text-sm text-slate-400 mt-1">Downloadable guides with high-resolution charts and trade playbooks.</p>
              </div>
              <Link href="/ebooks" className="text-sm text-emerald-400 hover:text-emerald-300 font-medium">
                Browse all eBooks &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {ebooks.map((ebook) => (
                <EbookCard key={ebook.id} {...ebook} />
              ))}
            </div>
          </section>
        )}

        {/* Courses Section */}
        {courses.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-emerald-400" />
                  Video Courses in {category.name}
                </h2>
                <p className="text-sm text-slate-400 mt-1">Structured modules, live market analysis, and downloadable resources.</p>
              </div>
              <Link href="/courses" className="text-sm text-emerald-400 hover:text-emerald-300 font-medium">
                Browse all Courses &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {courses.map((course) => (
                <CourseCard key={course.id} {...course} />
              ))}
            </div>
          </section>
        )}

        {/* Explore Other Categories */}
        <section className="pt-12 border-t border-slate-800">
          <h3 className="text-lg font-bold text-white mb-6">Explore Other Learning Categories</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Object.entries(categoryCatalog)
              .filter(([cSlug]) => cSlug !== slug)
              .map(([cSlug, cat]) => (
                <Link
                  key={cSlug}
                  href={`/categories/${cSlug}`}
                  className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-emerald-500/50 hover:bg-slate-900 transition-all text-center group"
                >
                  <p className="text-sm font-semibold text-slate-200 group-hover:text-emerald-400 transition-colors">
                    {cat.name}
                  </p>
                  <span className="text-xs text-slate-500 mt-1 block">View Catalog &rarr;</span>
                </Link>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}