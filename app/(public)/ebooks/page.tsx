import Link from "next/link";
import { BookOpen, Search, Filter, ShieldCheck, Sparkles } from "lucide-react";
import { EbookCard } from "@/components/products/EbookCard";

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
    category: { name: "Psychology", slug: "psychology" },
    featured: false,
    chapterCount: 8,
  },
  {
    id: "eb-4",
    title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
    slug: "technical-indicators-decoded",
    shortDescription: "Filter fakeouts and learn high-confluence indicator strategies that complement raw price action on intraday timeframes.",
    price: 449,
    category: { name: "Technical Analysis", slug: "technical-analysis" },
    featured: false,
    chapterCount: 9,
  },
  {
    id: "eb-5",
    title: "Swing Trading Strategies for Indian Equities",
    slug: "swing-trading-strategies-equities",
    shortDescription: "Identify multi-week trends, sector rotations, and stage analysis breakouts in mid-cap and large-cap NSE stocks.",
    price: 549,
    category: { name: "Swing Trading", slug: "swing-trading" },
    featured: false,
    chapterCount: 11,
  },
  {
    id: "eb-6",
    title: "Candlestick Patterns Encyclopedia",
    slug: "candlestick-patterns-encyclopedia",
    shortDescription: "The definitive reference manual for 40+ single, dual, and multi-candlestick reversal and continuation setups.",
    price: 349,
    category: { name: "Price Action", slug: "price-action" },
    featured: false,
    chapterCount: 7,
  },
];

import { getDevEbooks } from "@/lib/dev-store";

export const metadata = {
  title: "Trading eBooks — TradeGin",
  description: "Browse premium trading eBooks on price action, options strategies, technical analysis, and risk management.",
};

export default function EbooksCatalogPage() {
  const devEbooks = getDevEbooks().map((eb) => ({
    id: eb.id,
    title: eb.title,
    slug: eb.slug,
    shortDescription: eb.shortDescription || "",
    price: eb.price,
    category: { name: eb.category || "Price Action", slug: "price-action" },
    featured: eb.featured || false,
    chapterCount: eb.chapters?.length || 8,
  }));

  const ebooksList = [...allEbooks];
  for (const de of devEbooks) {
    if (!ebooksList.some((b) => b.id === de.id || b.slug === de.slug)) {
      ebooksList.unshift(de);
    }
  }

  return (
    <div className="bg-slate-50 min-h-screen py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-3">
            <BookOpen className="w-3.5 h-3.5" /> DIGITAL TRADING LIBRARY
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Trading eBooks & Field Guides
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mt-3">
            Concise, battle-tested trading manuals designed to be read in hours and applied for a lifetime. Read instantly online or offline.
          </p>
        </div>

        {/* Categories Bar & Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
              Category:
            </span>
            <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
              All eBooks
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Price Action
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Options Trading
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Psychology
            </button>
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100">
              Swing Trading
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search eBooks..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* eBooks Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {ebooksList.map((ebook) => (
            <EbookCard key={ebook.id} {...ebook} />
          ))}
        </div>

        {/* Guarantee Banner */}
        <div className="mt-16 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">
                Instant Delivery & Lifetime Upgrades
              </h3>
              <p className="text-sm text-slate-600">
                Purchase once and receive all future revisions and chapter updates directly in your TradeGin Library at no extra charge.
              </p>
            </div>
          </div>
          <Link
            href="/faq"
            className="shrink-0 px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
          >
            Read FAQs
          </Link>
        </div>
      </div>
    </div>
  );
}
