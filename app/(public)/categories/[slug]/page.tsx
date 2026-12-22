import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, GraduationCap, ChevronRight, Layers, ShieldCheck } from "lucide-react";
import { EbookCard } from "@/components/products/EbookCard";
import { CourseCard } from "@/components/products/CourseCard";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const category = await prisma.category.findFirst({
      where: { slug, active: true },
      select: { name: true, description: true },
    });

    if (!category) {
      return { title: "Category Not Found" };
    }

    return {
      title: `${category.name} — Courses & eBooks`,
      description:
        category.description ||
        `Browse ${category.name} trading eBooks and video masterclasses on TradeGin.`,
    };
  } catch {
    return { title: "Category" };
  }
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;

  const [category, otherCategories] = await Promise.all([
    prisma.category.findFirst({
      where: { slug, active: true },
      include: {
        ebooks: {
          where: { active: true },
          include: { chapters: { select: { id: true } } },
          orderBy: { createdAt: "desc" },
        },
        courses: {
          where: { active: true },
          include: { lessons: { select: { id: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.category.findMany({
      where: { active: true, slug: { not: slug } },
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
      take: 6,
    }),
  ]);

  if (!category) {
    notFound();
  }

  const ebooks = category.ebooks.map((b) => ({
    id: b.id,
    title: b.title,
    slug: b.slug,
    shortDescription: b.shortDescription || "",
    price: Number(b.price),
    category: { name: category.name, slug: category.slug },
    featured: b.featured,
    chapterCount: b.chapters.length,
  }));

  const courses = category.courses.map((c) => ({
    id: c.id,
    title: c.title,
    slug: c.slug,
    shortDescription: c.shortDescription || "",
    price: Number(c.price),
    category: { name: category.name, slug: category.slug },
    featured: c.featured,
    lessonCount: c.lessons.length,
    duration: "Self-Paced",
  }));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      {/* Breadcrumb Navigation */}
      <div className="max-w-7xl mx-auto mb-8">
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-sm text-slate-400">
          <Link href="/" className="hover:text-emerald-400 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4 text-slate-600" />
          <Link href="/categories" className="hover:text-emerald-400 transition-colors">Categories</Link>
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
        <p className="text-base text-slate-400 max-w-3xl leading-relaxed">
          {category.description ||
            "Master core setups, execution mechanics, and disciplined risk protocols in this trading domain."}
        </p>

        {/* Stats Pill */}
        <div className="flex flex-wrap items-center gap-6 mt-6 pt-6 border-t border-slate-800 text-sm text-slate-300">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <span>{ebooks.length} {ebooks.length === 1 ? "eBook" : "eBooks"}</span>
          </div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-400" />
            <span>{courses.length} {courses.length === 1 ? "Course" : "Courses"}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Practical Educational Curriculum</span>
          </div>
        </div>
      </div>

      {/* Main Catalog Content */}
      <div className="max-w-7xl mx-auto space-y-16">
        {ebooks.length === 0 && courses.length === 0 && (
          <div className="bg-slate-900 rounded-3xl p-12 text-center border border-slate-800 max-w-xl mx-auto">
            <Layers className="w-10 h-10 text-slate-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-white mb-2">No Products Listed Yet</h2>
            <p className="text-sm text-slate-400 mb-6">
              New eBooks and courses for {category.name} are being prepared.
            </p>
            <Link
              href="/categories"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors"
            >
              Browse All Categories
            </Link>
          </div>
        )}

        {/* eBooks Section */}
        {ebooks.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-emerald-400" />
                  eBooks in {category.name}
                </h2>
                <p className="text-sm text-slate-400 mt-1">Structured guides accessible in your protected Web Reader.</p>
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
        {isCoursesModuleEnabled() && courses.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-emerald-400" />
                  Video Courses in {category.name}
                </h2>
                <p className="text-sm text-slate-400 mt-1">Structured modules and self-paced market breakdowns.</p>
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
        {otherCategories.length > 0 && (
          <section className="pt-12 border-t border-slate-800">
            <h3 className="text-lg font-bold text-white mb-6">Explore Other Learning Categories</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {otherCategories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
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
        )}
      </div>
    </div>
  );
}
