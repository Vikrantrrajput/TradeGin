import { Metadata } from "next";
import Link from "next/link";
import { FolderTree, BookOpen, GraduationCap, ChevronRight, Layers, Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import { getDevCategories, getDevEbooks, getDevCourses } from "@/lib/dev-store";
import { isCoursesModuleEnabled } from "@/lib/features";

export const metadata: Metadata = {
  title: "Product Categories & Learning Paths | TradeGin",
  description: "Browse curated trading categories including Technical Analysis, Price Action, Options Trading, Risk Management, and Systematic Trading Strategies.",
};

export const dynamic = "force-dynamic";

export default async function CategoriesCatalogPage() {
  let categories: any[] = [];

  try {
    const dbCategories = await prisma.category.findMany({
      where: { active: true },
      include: {
        _count: {
          select: { ebooks: true, courses: true },
        },
      },
      orderBy: { name: "asc" },
    });

    categories = dbCategories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      type: c.type,
      ebooksCount: c._count.ebooks,
      coursesCount: c._count.courses,
    }));
  } catch (err) {
    console.warn("Prisma categories query skipped, reading from dev store:", err);
  }

  // Fallback to dev-store ONLY in non-production if DB is offline
  if (categories.length === 0 && process.env.NODE_ENV !== "production") {
    const devCats = getDevCategories().filter((c) => c.active !== false);
    const devEbooks = getDevEbooks().filter((e) => e.active !== false);
    const devCourses = getDevCourses().filter((c) => c.active !== false);

    categories = devCats.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      type: c.type,
      ebooksCount: devEbooks.filter((e) => e.category === c.name).length,
      coursesCount: devCourses.filter((cs) => cs.category === c.name).length,
    }));
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24">
      {/* Hero Section */}
      <section className="bg-slate-950 text-white py-16 sm:py-20 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold mb-4">
            <FolderTree className="w-4 h-4" />
            <span>Structured Learning Taxonomy</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
            Explore Trading Categories
          </h1>
          <p className="mt-4 text-slate-400 max-w-2xl mx-auto text-sm sm:text-base leading-relaxed">
            From candlestick price action and multi-timeframe chart mechanics to advanced options hedging and institutional order flow. Choose your domain.
          </p>
        </div>
      </section>

      {/* Main Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 sm:mt-16">
        {categories.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 max-w-lg mx-auto shadow-sm">
            <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-800">Categories Being Updated</h3>
            <p className="text-xs text-slate-500 mt-1">
              New learning tracks and product categories are currently being added. Check back soon.
            </p>
            <Link
              href={isCoursesModuleEnabled() ? "/courses" : "/strategies"}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 transition-colors"
            >
              {isCoursesModuleEnabled() ? "Browse All Courses" : "Browse Trading Strategies"}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {categories.map((cat) => (
              <Link
                key={cat.id || cat.slug}
                href={`/categories/${cat.slug}`}
                className="group bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 hover:border-emerald-300 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm group-hover:scale-105 transition-transform">
                      <FolderTree className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50/80 px-2.5 py-0.5 rounded-full border border-emerald-100">
                      {cat.type === "COURSE"
                        ? isCoursesModuleEnabled()
                          ? "Courses Track"
                          : "Strategies Track"
                        : cat.type === "EBOOK"
                        ? "eBooks Track"
                        : "All Products"}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    {cat.name}
                  </h3>

                  <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed">
                    {cat.description || "Master core setups, execution mechanics, and disciplined risk protocols."}
                  </p>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-600">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                      <span>{cat.ebooksCount} eBooks</span>
                    </span>
                    {isCoursesModuleEnabled() && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="flex items-center gap-1">
                          <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                          <span>{cat.coursesCount} Courses</span>
                        </span>
                      </>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-emerald-600 font-bold group-hover:translate-x-1 transition-transform">
                    View
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
