import { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Clock, Calendar, ArrowRight, Sparkles, TrendingUp, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Trading Guides & Market Insights | TradeGin Blog",
  description: "Free in-depth educational articles, price action breakdowns, option trading playbooks, and risk management strategies for active traders.",
  alternates: {
    canonical: "https://tradegin.com/blog",
  },
};

export const blogPosts = [
  {
    slug: "5-price-action-patterns-index-traders",
    title: "5 High-Probability Price Action Patterns for Nifty & Bank Nifty",
    excerpt: "Breakdowns of liquidity sweeps, fair value gaps, failed breakouts, and inside-day consolidations that institutional algorithms respect.",
    category: "Price Action",
    categorySlug: "price-action",
    readTime: "7 min read",
    publishedAt: "Oct 8, 2026",
    author: "TradeGin Research Team",
    featured: true,
  },
  {
    slug: "option-greeks-demystified-implied-volatility",
    title: "Option Greeks Demystified: How Delta & IV Crush Impact Option Buyers",
    excerpt: "Why buying out-of-the-money options often leads to steady capital decay, and how to use Delta and Vega to your advantage.",
    category: "Options Trading",
    categorySlug: "options-trading",
    readTime: "9 min read",
    publishedAt: "Oct 5, 2026",
    author: "Derivatives Desk",
    featured: false,
  },
  {
    slug: "the-one-percent-risk-rule-position-sizing",
    title: "The 1% Risk Rule: The Exact Mathematics of Capital Preservation",
    excerpt: "How professional proprietary desk traders calculate lot size per trade to survive long losing streaks and avoid catastrophic account drawdowns.",
    category: "Risk Management",
    categorySlug: "psychology",
    readTime: "6 min read",
    publishedAt: "Oct 2, 2026",
    author: "TradeGin Desk",
    featured: false,
  },
  {
    slug: "order-flow-delta-divergence-explained",
    title: "Reading Order Flow: Spotting Absorption & Delta Divergence",
    excerpt: "How footprint charts reveal large institutional limit orders absorbing market participants at key daily high and low levels.",
    category: "Order Flow",
    categorySlug: "order-flow",
    readTime: "8 min read",
    publishedAt: "Sep 28, 2026",
    author: "Order Flow Analyst",
    featured: false,
  },
];

export default function BlogListingPage() {
  const featuredPost = blogPosts.find((p) => p.featured) || blogPosts[0];
  const regularPosts = blogPosts.filter((p) => p.slug !== featuredPost.slug);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-wide uppercase mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Educational Research & Guides
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight mb-4">
            TradeGin Knowledge Hub
          </h1>
          <p className="text-lg text-slate-400">
            Actionable trading concepts, deep-dive strategy analyses, and structural risk management principles designed to accelerate your learning curve.
          </p>
        </div>

        {/* Featured Post Card */}
        {featuredPost && (
          <div className="mb-16">
            <Link
              href={`/blog/${featuredPost.slug}`}
              className="group block relative overflow-hidden rounded-3xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 transition-all p-8 sm:p-12"
            >
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold mb-4">
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider">
                  Featured Guide
                </span>
                <span className="text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {featuredPost.publishedAt}
                </span>
                <span className="text-slate-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {featuredPost.readTime}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white group-hover:text-emerald-400 transition-colors mb-4">
                {featuredPost.title}
              </h2>
              <p className="text-base sm:text-lg text-slate-400 max-w-4xl leading-relaxed mb-6">
                {featuredPost.excerpt}
              </p>
              <div className="flex items-center gap-2 text-emerald-400 font-semibold group-hover:translate-x-2 transition-transform">
                <span>Read Full Article</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          </div>
        )}

        {/* Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {regularPosts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group flex flex-col justify-between p-6 sm:p-8 rounded-2xl bg-slate-900/70 border border-slate-800/80 hover:border-emerald-500/40 hover:bg-slate-900 transition-all"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
                  <span className="px-2.5 py-1 rounded-md bg-slate-800 text-emerald-400 font-medium">
                    {post.category}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {post.readTime}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-white group-hover:text-emerald-400 transition-colors mb-3 leading-snug">
                  {post.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed mb-6">
                  {post.excerpt}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>{post.publishedAt}</span>
                <span className="text-emerald-400 font-semibold group-hover:translate-x-1 transition-transform flex items-center gap-1">
                  Read &rarr;
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}