import Link from "next/link";
import { TrendingUp, ShieldCheck, Sparkles, BookOpen, GraduationCap, Zap, Target } from "lucide-react";
import { StrategyCard } from "@/components/products/StrategyCard";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const metadata = {
  title: "High-Probability Trading Strategies — TradeGin",
  description: "Institutional-grade setups for Nifty, Bank Nifty, and Indian equities. Complete with backtested win rates, risk-reward ratios, and precise execution checklists.",
};

export const dynamic = "force-dynamic";

export default async function StrategiesCatalogPage() {
  const coursesEnabled = isCoursesModuleEnabled();
  let dbStrategies: any[] = [];
  try {
    dbStrategies = await prisma.strategy.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });
  } catch (err) {
    console.warn("Prisma strategies query error:", err);
  }

  const categories = Array.from(
    new Set(dbStrategies.map((s) => s.category).filter(Boolean))
  );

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

        {/* Content Section */}
        {dbStrategies.length === 0 ? (
          /* Clean Empty State */
          <div className="bg-white rounded-3xl p-12 sm:p-16 text-center border border-slate-200/80 shadow-sm max-w-2xl mx-auto my-8">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-5">
              <TrendingUp className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              Trading Strategies Coming Soon
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
              Our proprietary trading frameworks and rule-based execution playbooks are currently being documented. Please check back soon for verified setups!
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/ebooks"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <BookOpen className="w-4 h-4" /> Browse eBooks
              </Link>
              <Link
                href={coursesEnabled ? "/courses" : "/ebooks"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
              >
                <GraduationCap className="w-4 h-4" />{" "}
                {coursesEnabled ? "Explore Courses" : "View Strategy eBooks"}
              </Link>
            </div>
          </div>
        ) : (
          <div>
            {/* Category Filter Pills */}
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                  Category:
                </span>
                <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
                  All Strategies ({dbStrategies.length})
                </span>
                {categories.map((cat) => (
                  <span
                    key={cat}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 bg-slate-100"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            )}

            {/* Strategy Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {dbStrategies.map((s) => (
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
                  rules={s.rules || []}
                  indicatorBadge={s.indicatorBadge || "Pure Price Action"}
                  difficulty={s.difficulty}
                  price={Number(s.price ?? 0)}
                  coverImage={s.coverImage || null}
                  hasPdf={Boolean(s.fileKey)}
                  pages={s.pages || null}
                />
              ))}
            </div>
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
                Even high-probability trading strategies require strict position sizing and defined risk parameters. Never trade without a predefined stop loss in your broker terminal.
              </p>
            </div>
          </div>
          <Link
            href={coursesEnabled ? "/courses" : "/ebooks"}
            className="shrink-0 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors border border-white/10"
          >
            {coursesEnabled ? "Learn Risk Systems" : "Browse eBooks Library"}
          </Link>
        </div>
      </div>
    </div>
  );
}
