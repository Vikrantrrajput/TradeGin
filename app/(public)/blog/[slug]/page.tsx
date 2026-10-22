import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Calendar, User, BookOpen, GraduationCap, Share2, Sparkles, ShieldCheck } from "lucide-react";

interface BlogPostData {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  categorySlug: string;
  readTime: string;
  publishedAt: string;
  author: string;
  content: string[];
  relatedProductId?: string;
  relatedProductType?: "EBOOK" | "COURSE";
  relatedProductTitle?: string;
  relatedProductSlug?: string;
}

const articles: Record<string, BlogPostData> = {
  "5-price-action-patterns-index-traders": {
    slug: "5-price-action-patterns-index-traders",
    title: "5 High-Probability Price Action Patterns for Nifty & Bank Nifty",
    excerpt: "Breakdowns of liquidity sweeps, fair value gaps, failed breakouts, and inside-day consolidations that institutional algorithms respect.",
    category: "Price Action",
    categorySlug: "price-action",
    readTime: "7 min read",
    publishedAt: "Oct 8, 2026",
    author: "TradeGin Research Team",
    relatedProductType: "EBOOK",
    relatedProductTitle: "Mastering Price Action Trading in Indian Markets",
    relatedProductSlug: "mastering-price-action-trading",
    content: [
      "In the fast-moving intraday world of Nifty and Bank Nifty, retail indicators often lag behind real price developments. Professional floor and algorithmic traders look primarily at market structure, order book liquidity, and clear auction rejections.",
      "Pattern 1: The Liquidity Sweep & Reversal. Often occurring near the previous day's high or low, this setup traps early breakout traders before aggressively reversing back into the trading range. Recognizing that false breakouts are deliberate liquidity-seeking events changes how you look at support and resistance.",
      "Pattern 2: The Fair Value Gap (FVG). When aggressive institutional buying or selling occurs, the market creates an imbalance where three consecutive candles leave an unauctioned pocket. Price frequently retraces into these imbalances to fill orders before resuming the primary trend.",
      "Pattern 3: Inside-Day Consolidation Breakouts. Days of low volatility compress energy like a spring. When price leaves the high or low of an inside day with expanding volume, follow-through trends can offer 1:3 or higher risk-to-reward ratios.",
      "Conclusion & Risk Discipline: No pattern works 100% of the time. The edge comes from executing high-confluence setups consistently while strictly cutting losses when the setup invalidates.",
    ],
  },
  "option-greeks-demystified-implied-volatility": {
    slug: "option-greeks-demystified-implied-volatility",
    title: "Option Greeks Demystified: How Delta & IV Crush Impact Option Buyers",
    excerpt: "Why buying out-of-the-money options often leads to steady capital decay, and how to use Delta and Vega to your advantage.",
    category: "Options Trading",
    categorySlug: "options-trading",
    readTime: "9 min read",
    publishedAt: "Oct 5, 2026",
    author: "Derivatives Desk",
    relatedProductType: "COURSE",
    relatedProductTitle: "Bank Nifty & Nifty Intraday Options Playbook",
    relatedProductSlug: "bank-nifty-options-playbook",
    content: [
      "Many novice derivative traders jump into purchasing cheap Out-of-the-Money (OTM) calls and puts because of the perceived asymmetric payoff. However, without a deep appreciation for the Greeks, option buying becomes an uphill battle against time and volatility.",
      "Delta measures the sensitivity of an option's theoretical price to a one-point change in the underlying asset. Deep OTM strikes possess low Delta, meaning even significant moves in the index result in modest premium increases.",
      "Theta represents the relentless ticking clock of options. Every night you hold a long option position, Theta extracts intrinsic monetary value. On expiry days, Theta decay accelerates exponentially.",
      "Vega & Implied Volatility (IV): When IV spikes before major economic events or monetary policy announcements, option premiums swell. The moment the news passes, IV collapses — a phenomenon known as IV crush that destroys option buyer positions even if the direction was correct.",
      "Strategic Takeaway: High-probability options trading demands alignment across direction, timing, and volatility environment. Combining hedged option spreads significantly dampens Greek vulnerability.",
    ],
  },
  "the-one-percent-risk-rule-position-sizing": {
    slug: "the-one-percent-risk-rule-position-sizing",
    title: "The 1% Risk Rule: The Exact Mathematics of Capital Preservation",
    excerpt: "How professional proprietary desk traders calculate lot size per trade to survive long losing streaks and avoid catastrophic account drawdowns.",
    category: "Risk Management",
    categorySlug: "psychology",
    readTime: "6 min read",
    publishedAt: "Oct 2, 2026",
    author: "TradeGin Desk",
    relatedProductType: "EBOOK",
    relatedProductTitle: "Risk Management & The Disciplined Trader's Mindset",
    relatedProductSlug: "risk-management-mindset",
    content: [
      "Ask veteran traders the secret to their longevity, and they will seldom point to a proprietary candlestick indicator. Instead, they point to capital preservation and mathematical position sizing.",
      "The 1% Rule states that on any single trade, your maximum allowable loss must never exceed 1% of your total trading capital. If your trading account holds ₹100,000, your stop-loss must never risk more than ₹1,000.",
      "Position Sizing Formula: Position Size = (Account Capital * Risk %) / (Entry Price - Stop Loss Price). This simple equation dictates your quantity — not greed, excitement, or gut feeling.",
      "Surviving Drawdowns: At 1% risk per trade, it takes 20 consecutive losing trades to lose roughly 18% of your account. At 5% or 10% risk, a brief bad streak can permanently wipe out your trading journey.",
      "Summary: Professional trading is fundamentally a game of risk management where profit is a natural byproduct of disciplined execution.",
    ],
  },
  "order-flow-delta-divergence-explained": {
    slug: "order-flow-delta-divergence-explained",
    title: "Reading Order Flow: Spotting Absorption & Delta Divergence",
    excerpt: "How footprint charts reveal large institutional limit orders absorbing market participants at key daily high and low levels.",
    category: "Order Flow",
    categorySlug: "order-flow",
    readTime: "8 min read",
    publishedAt: "Sep 28, 2026",
    author: "Order Flow Analyst",
    relatedProductType: "COURSE",
    relatedProductTitle: "Advanced Institutional Order Flow & Volume Profile",
    relatedProductSlug: "institutional-order-flow",
    content: [
      "While standard candlestick charts summarize Open, High, Low, and Close, Order Flow tools show the true volume auctioned at each bid and ask price tick.",
      "Understanding Delta: Delta is the difference between market buy volume (aggressive buyers) and market sell volume (aggressive sellers) within a candle.",
      "What is Delta Divergence? When price makes a new high for the session, but Delta is significantly negative, it signals that aggressive buyers are drying up, or heavy passive limit sellers are absorbing market buy orders.",
      "Spotting Absorption: High volume traded at the candle extreme without price progression is the hallmark of institutional absorption. Recognizing this allows traders to position alongside smart-money participants before momentum shifts.",
    ],
  },
};

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = articles[slug];
  if (!article) return { title: "Article Not Found | TradeGin" };

  return {
    title: `${article.title} | TradeGin Knowledge Hub`,
    description: article.excerpt,
    openGraph: {
      title: article.title,
      description: article.excerpt,
      type: "article",
      publishedTime: article.publishedAt,
      authors: [article.author],
    },
    alternates: {
      canonical: `https://tradegin.com/blog/${slug}`,
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const article = articles[slug];

  if (!article) notFound();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      <article className="max-w-4xl mx-auto">
        {/* Back Link */}
        <div className="mb-8">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Knowledge Hub
          </Link>
        </div>

        {/* Article Meta Header */}
        <header className="mb-12 pb-8 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold mb-4">
            <Link
              href={`/categories/${article.categorySlug}`}
              className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider hover:bg-emerald-500/30 transition-colors"
            >
              {article.category}
            </Link>
            <span className="text-slate-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {article.publishedAt}
            </span>
            <span className="text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {article.readTime}
            </span>
            <span className="text-slate-400 flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              {article.author}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight mb-6">
            {article.title}
          </h1>

          <p className="text-lg sm:text-xl text-slate-300 font-normal leading-relaxed">
            {article.excerpt}
          </p>
        </header>

        {/* Article Body */}
        <div className="space-y-6 text-slate-300 text-lg leading-relaxed font-normal">
          {article.content.map((paragraph, idx) => (
            <p key={idx} className="leading-8">
              {paragraph}
            </p>
          ))}
        </div>

        {/* Structured SEO Disclaimer */}
        <div className="my-12 p-6 rounded-2xl bg-slate-900/80 border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
          <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-2">
            <ShieldCheck className="w-4 h-4" />
            Educational Disclaimer
          </div>
          All content on TradeGin is prepared strictly for financial education and trading literacy. TradeGin is not a SEBI-registered advisor and does not provide financial advice, tips, or guaranteed return claims. Derivatives trading involves substantial risk of capital loss.
        </div>

        {/* Related Product Promotion Card */}
        {article.relatedProductSlug && (
          <div className="p-8 rounded-3xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider block mb-1">
                Recommended Deep Dive
              </span>
              <h3 className="text-xl font-bold text-white mb-2">
                {article.relatedProductTitle}
              </h3>
              <p className="text-sm text-slate-400">
                Accelerate your learning with verified charts, practical examples, and downloadable playbooks.
              </p>
            </div>
            <Link
              href={article.relatedProductType === "EBOOK" ? `/ebooks/${article.relatedProductSlug}` : `/courses/${article.relatedProductSlug}`}
              className="whitespace-nowrap px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg shadow-emerald-500/20"
            >
              Explore {article.relatedProductType === "EBOOK" ? "eBook" : "Masterclass"} &rarr;
            </Link>
          </div>
        )}
      </article>
    </div>
  );
}