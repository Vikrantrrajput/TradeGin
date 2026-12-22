import { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Sparkles, GraduationCap, Clock, User, ArrowRight, FileText } from "lucide-react";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const metadata: Metadata = {
  title: "Trading Guides & Market Insights | TradeGin Blog",
  description: "Free in-depth educational articles, price action breakdowns, option trading playbooks, and risk management strategies for active traders.",
  alternates: {
    canonical: "https://tradegin.in/blog",
  },
};

export const dynamic = "force-dynamic";

export default async function BlogListingPage() {
  let dbArticles: any[] = [];
  try {
    dbArticles = await prisma.article.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });
  } catch (err) {
    console.warn("Prisma articles query error:", err);
  }

  const categories = Array.from(
    new Set(dbArticles.map((a) => a.category).filter(Boolean))
  );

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

        {/* Content Section */}
        {dbArticles.length === 0 ? (
          /* Clean Empty State */
          <div className="max-w-2xl mx-auto bg-slate-900 border border-slate-800 rounded-3xl p-12 sm:p-16 text-center shadow-xl">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto mb-5">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              Articles & Market Insights Coming Soon
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto mb-8 leading-relaxed">
              Our market research desk is curating in-depth price action breakdowns and risk management commentary. Check back soon for our newest publications!
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/ebooks"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
              >
                <BookOpen className="w-4 h-4" /> Browse eBooks
              </Link>
              <Link
                href={isCoursesModuleEnabled() ? "/courses" : "/strategies"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors border border-slate-700"
              >
                <GraduationCap className="w-4 h-4" />{" "}
                {isCoursesModuleEnabled() ? "Explore Courses" : "Explore Strategies"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Category Pills */}
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500 text-slate-950">
                  All Guides ({dbArticles.length})
                </span>
                {categories.map((cat) => (
                  <span
                    key={cat}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-400 bg-slate-900 border border-slate-800"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            )}

            {/* Articles Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {dbArticles.map((article) => (
                <article
                  key={article.id}
                  className="group flex flex-col bg-slate-900 rounded-3xl border border-slate-800/80 overflow-hidden shadow-lg hover:border-emerald-500/50 transition-all duration-300 hover:-translate-y-1"
                >
                  {article.coverImage && (
                    <div className="h-48 w-full overflow-hidden bg-slate-800 relative">
                      <img
                        src={article.coverImage}
                        alt={article.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                  )}

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-[11px] font-bold uppercase tracking-wider border border-emerald-500/20">
                          {article.category}
                        </span>
                        <span className="text-[11px] text-slate-400 flex items-center gap-1 font-medium">
                          <Clock className="w-3 h-3" /> {article.readTime}
                        </span>
                      </div>

                      <h2 className="text-xl font-black text-white group-hover:text-emerald-400 transition-colors mb-3 leading-snug">
                        <Link href={`/blog/${article.slug}`}>{article.title}</Link>
                      </h2>

                      {article.excerpt && (
                        <p className="text-sm text-slate-400 line-clamp-3 leading-relaxed mb-4">
                          {article.excerpt}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between mt-auto">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        <span>{article.author}</span>
                      </div>

                      <Link
                        href={`/blog/${article.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                      >
                        Read Guide <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
