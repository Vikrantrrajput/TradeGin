import Link from "next/link";
import { BookOpen, Search, ShieldCheck, GraduationCap } from "lucide-react";
import { EbookCard } from "@/components/products/EbookCard";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const metadata = {
  title: "Trading eBooks — TradeGin",
  description: "Browse premium trading eBooks on price action, options strategies, technical analysis, and risk management.",
};

export const dynamic = "force-dynamic";

export default async function EbooksCatalogPage() {
  let dbEbooks: any[] = [];
  try {
    dbEbooks = await prisma.ebook.findMany({
      where: { active: true },
      include: { category: true, chapters: true },
      orderBy: { createdAt: "desc" },
    });
  } catch (err) {
    console.warn("Prisma ebooks query skipped:", err);
  }

  const ebooksList = dbEbooks.map((b) => ({
    id: b.id,
    title: b.title,
    slug: b.slug,
    shortDescription: b.shortDescription || "",
    price: Number(b.price),
    coverImage: b.coverImage || null,
    category: {
      name: b.category?.name || "General Trading",
      slug: b.category?.slug || "general-trading",
    },
    featured: b.featured || false,
    chapterCount: b.chapters?.length || 0,
  }));

  const categories = Array.from(
    new Set(ebooksList.map((eb) => eb.category.name).filter(Boolean))
  );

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
            Concise, practical trading manuals designed to be read in hours and applied for a lifetime. Read instantly in our protected web reader.
          </p>
        </div>

        {/* Categories Bar & Search */}
        {ebooksList.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                Category:
              </span>
              <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
                All eBooks
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  {cat}
                </button>
              ))}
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
        )}

        {/* eBooks Grid or Professional Empty State */}
        {ebooksList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {ebooksList.map((ebook) => (
              <EbookCard key={ebook.id} {...ebook} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-12 sm:p-16 text-center border border-slate-200/80 shadow-sm max-w-2xl mx-auto my-8">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-5">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              No eBooks Currently Listed
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
              Our digital trading library is currently being curated. Please check back soon for our upcoming publications and field guides!
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={isCoursesModuleEnabled() ? "/courses" : "/strategies"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <GraduationCap className="w-4 h-4" />{" "}
                {isCoursesModuleEnabled() ? "Explore Courses" : "Explore Strategies"}
              </Link>
              <Link
                href="/"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
              >
                Return Home
              </Link>
            </div>
          </div>
        )}

        {/* Guarantee Banner */}
        <div className="mt-16 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">
                Instant Delivery & Protected In-Browser Web Reader
              </h3>
              <p className="text-sm text-slate-600">
                Purchase once and access your interactive reading library instantly on desktop, tablet, or phone with zero installation required.
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="shrink-0 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            Create Free Account
          </Link>
        </div>
      </div>
    </div>
  );
}
