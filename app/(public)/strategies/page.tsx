"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { TrendingUp, Search, Filter, ShieldCheck, Zap, Sparkles, BookOpen, GraduationCap } from "lucide-react";
import { StrategyCard } from "@/components/products/StrategyCard";

export const strategiesData = [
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
    description:
      "Exploits dynamic support/resistance at the Central Pivot Range. Identifies high-probability reversal sweeps when price tests narrow CPR with 20 EMA confluence.",
    rules: [
      "Check Daily CPR width: Narrow CPR indicates impending high-velocity directional breakout.",
      "Wait for first 15-minute candle to confirm bias above/below Pivot (P).",
      "Enter upon 5m candle closing back inside the CPR boundary with stop-loss below CPR bottom.",
    ],
  },
  {
    id: "strat-2",
    title: "Smart Money Liquidity Sweep & Fair Value Gap (FVG)",
    slug: "smart-money-liquidity-sweep",
    category: "Price Action",
    timeframe: "15m",
    winRate: "69%",
    riskReward: "1 : 3.0",
    market: "Index & Liquid Stocks",
    difficulty: "Advanced" as const,
    indicatorBadge: "Order Flow & FVG",
    description:
      "Institutions hunt retail stop-losses above Previous Day High (PDH) or below Previous Day Low (PDL). We enter on displacement candles mitigating the created Fair Value Gap.",
    rules: [
      "Identify liquidity pool above swing highs or equal highs (EQH).",
      "Observe rapid wick sweep that promptly closes back inside previous range.",
      "Enter on limit retest of the 15m Fair Value Gap with defined invalidation at the sweep wick peak.",
    ],
  },
  {
    id: "strat-3",
    title: "9:20 AM Bank Nifty Delta-Neutral Hedged Straddle",
    slug: "920-bank-nifty-straddle",
    category: "Options Selling",
    timeframe: "Intraday (9:20-15:15)",
    winRate: "75%",
    riskReward: "1 : 1.6",
    market: "Bank Nifty Options",
    difficulty: "Intermediate" as const,
    indicatorBadge: "Options Greeks / Theta",
    description:
      "Captures early morning Implied Volatility crush and rapid intraday Theta decay by simultaneously writing ATM Call and Put with algorithmic stop-loss protection.",
    rules: [
      "Execute precisely at 09:20 AM: Sell 1 ATM CE and 1 ATM PE in current weekly expiry.",
      "Place individual hard stop-loss at 25% to 30% of each leg's entry premium.",
      "If one leg hits SL, trail the winning leg or shift trailing stop to cost price.",
    ],
  },
  {
    id: "strat-4",
    title: "Volume Profile Point of Control (POC) Mean Reversion",
    slug: "volume-profile-poc-reversion",
    category: "Order Flow",
    timeframe: "30m",
    winRate: "67%",
    riskReward: "1 : 2.5",
    market: "Nifty Futures & Heavyweights",
    difficulty: "Advanced" as const,
    indicatorBadge: "Volume at Price / POC",
    description:
      "Trading the rejection of Value Area High (VAH) or Value Area Low (VAL). When auction volume drops at extremities, price reliably rotates back to high-volume consensus.",
    rules: [
      "Plot developing Value Area (70% volume distribution) on the current session.",
      "Wait for price to poke beyond VAH/VAL and show negative delta divergence.",
      "Trigger short/long targeting the developing POC with 1:2.5 minimum target.",
    ],
  },
  {
    id: "strat-5",
    title: "Multi-Timeframe EMA Trend Continuation & Bull Flag",
    slug: "multi-timeframe-ema-bull-flag",
    category: "Swing Trading",
    timeframe: "Daily / 1-Hour",
    winRate: "65%",
    riskReward: "1 : 3.5",
    market: "NSE Equity Stocks",
    difficulty: "Beginner" as const,
    indicatorBadge: "20 / 50 / 200 EMA Stack",
    description:
      "Rides dominant institutional accumulation trends in leading sectoral stocks. Catches low-risk swing entries on tight flag consolidations resting upon rising moving averages.",
    rules: [
      "Filter stocks where 20 EMA > 50 EMA > 200 EMA on Daily chart with rising RS rating.",
      "Wait for 3-7 day tight consolidation on declining volume (orderly pullback).",
      "Enter on high-volume breakout of upper flag trendline with stop-loss beneath flag swing low.",
    ],
  },
  {
    id: "strat-6",
    title: "Expiry Day 1:30 PM Gamma Blast Scalp",
    slug: "expiry-gamma-blast-scalp",
    category: "Options Scalping",
    timeframe: "3m / 5m",
    winRate: "63%",
    riskReward: "1 : 3.0",
    market: "Nifty / Sensex Expiry",
    difficulty: "Advanced" as const,
    indicatorBadge: "Gamma & Open Interest",
    description:
      "Capitalizes on severe short-covering rushes on weekly expiry afternoons when trapped option sellers are forced to panic-cover underwater strikes.",
    rules: [
      "Monitor Open Interest unwinding on PCR and strike change between 1:15 PM and 2:00 PM.",
      "Identify 30-minute range breakout on the underlying spot chart.",
      "Buy slightly OTM options priced between ₹20 - ₹40 with strict 40% risk allocation.",
    ],
  },
];

const categories = [
  "All Strategies",
  "Intraday Index",
  "Price Action",
  "Options Selling",
  "Order Flow",
  "Swing Trading",
  "Options Scalping",
];

export default function StrategiesCatalogPage() {
  const [selectedCategory, setSelectedCategory] = useState("All Strategies");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredStrategies = useMemo(() => {
    return strategiesData.filter((strat) => {
      const matchesCategory =
        selectedCategory === "All Strategies" || strat.category === selectedCategory;
      const matchesSearch =
        strat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        strat.market.toLowerCase().includes(searchQuery.toLowerCase()) ||
        strat.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="bg-slate-50 min-h-screen py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-3">
            <TrendingUp className="w-3.5 h-3.5" /> PROVEN MARKET SETUPS
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            High-Probability Trading Strategies
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mt-3">
            Institutional-grade setups for Nifty, Bank Nifty, and Indian equities. Complete with backtested win rates, risk-reward ratios, and precise execution checklists.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
          {/* Categories */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
              Category:
            </span>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  selectedCategory === cat
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search setups, market, rules..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent bg-slate-50 focus:bg-white transition-all"
            />
          </div>
        </div>

        {/* Strategies Grid */}
        {filteredStrategies.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredStrategies.map((strategy) => (
              <StrategyCard key={strategy.id} {...strategy} />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
            <p className="text-slate-500 text-sm">No strategies found matching your search.</p>
            <button
              onClick={() => {
                setSelectedCategory("All Strategies");
                setSearchQuery("");
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Risk Disclaimer Box */}
        <div className="mt-16 p-6 rounded-3xl bg-slate-900 text-slate-300 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-base">Execution Discipline is Key</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Even a strategy with 70% win rate can lead to drawdowns without strict position sizing (max 1-2% risk per trade). Never trade setups without a predefined stop loss in your broker terminal.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/ebooks"
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 transition-colors"
            >
              Read Risk eBook
            </Link>
            <Link
              href="/courses"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
            >
              Watch Live Breakdowns
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
