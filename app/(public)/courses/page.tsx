import Link from "next/link";
import { GraduationCap, Search, PlayCircle, BookOpen, Sparkles } from "lucide-react";
import { CourseCard } from "@/components/products/CourseCard";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const metadata = {
  title: "Trading Video Courses — TradeGin",
  description: "High-definition video courses on Price Action, Options Trading, Order Flow and Quantitative Analysis.",
};

export const dynamic = "force-dynamic";

export default async function CoursesCatalogPage() {
  if (!isCoursesModuleEnabled()) {
    return (
      <div className="bg-slate-50 min-h-screen py-16 md:py-24">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center">
          <div className="bg-white rounded-3xl p-8 sm:p-14 border border-slate-200/80 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-5">
              <GraduationCap className="w-8 h-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mb-3">
              Video Courses Temporarily Unavailable
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-md mx-auto mb-8 leading-relaxed">
              We are currently focusing on structured trading eBooks and PDF-based trading strategy playbooks. Explore our active catalog below.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/ebooks"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
              >
                <BookOpen className="w-4 h-4" /> Browse eBooks
              </Link>
              <Link
                href="/strategies"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <Sparkles className="w-4 h-4" /> Explore Strategies
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  let dbCourses: any[] = [];
  try {
    dbCourses = await prisma.course.findMany({
      where: { active: true },
      include: { category: true, lessons: true },
      orderBy: { createdAt: "desc" },
    });
  } catch (err) {
    console.warn("Prisma courses query skipped:", err);
  }

  const coursesList = dbCourses.map((c) => ({
    id: c.id,
    title: c.title,
    slug: c.slug,
    shortDescription: c.shortDescription || "",
    price: Number(c.price),
    category: {
      name: c.category?.name || "General Trading",
      slug: c.category?.slug || "general-trading",
    },
    featured: c.featured || false,
    lessonCount: c.lessons?.length || 0,
    duration: "Self-Paced",
  }));

  const categories = Array.from(
    new Set(coursesList.map((c) => c.category.name).filter(Boolean))
  );

  return (
    <div className="bg-slate-50 min-h-screen py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-3">
            <GraduationCap className="w-3.5 h-3.5" /> VIDEO MASTERCLASSES
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Institutional Video Masterclasses
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mt-3">
            Structured video masterclasses with real chart breakdowns, risk management principles, and step-by-step frameworks.
          </p>
        </div>

        {/* Categories Bar & Search */}
        {coursesList.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                Topic:
              </span>
              <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
                All Courses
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
                  placeholder="Search courses..."
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Courses Grid or Professional Empty State */}
        {coursesList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {coursesList.map((course) => (
              <CourseCard key={course.id} {...course} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-12 sm:p-16 text-center border border-slate-200/80 shadow-sm max-w-2xl mx-auto my-8">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-5">
              <GraduationCap className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              No Courses Currently Listed
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
              Our video masterclass curriculum is currently being updated by instructors. Please check back soon for our upcoming course releases!
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/ebooks"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <BookOpen className="w-4 h-4" /> Browse eBooks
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

        {/* Features Banner */}
        <div className="mt-16 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <PlayCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">
                Self-Paced Learning with Dedicated Lesson Tracking
              </h3>
              <p className="text-sm text-slate-600">
                Pick up right where you left off with our built-in progress tracker and stream in 1080p on your desktop, tablet, or phone.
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
