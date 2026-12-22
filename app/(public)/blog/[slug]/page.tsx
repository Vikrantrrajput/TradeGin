import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, User, Calendar, BookOpen, Share2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await prisma.article.findUnique({
    where: { slug },
  });

  if (!article || !article.active) {
    return {
      title: "Article Not Found — TradeGin",
    };
  }

  return {
    title: `${article.title} — TradeGin Knowledge Hub`,
    description: article.excerpt || article.content.slice(0, 160),
    openGraph: {
      title: article.title,
      description: article.excerpt || article.content.slice(0, 160),
      type: "article",
      images: article.coverImage ? [article.coverImage] : [],
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const article = await prisma.article.findUnique({
    where: { slug },
  });

  if (!article || !article.active) {
    notFound();
  }

  const formattedDate = new Date(article.createdAt).toLocaleDateString("en-IN", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Back Link */}
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-emerald-400 transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Knowledge Hub
        </Link>

        {/* Article Header */}
        <header className="mb-10">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold uppercase tracking-wider border border-emerald-500/20">
              {article.category}
            </span>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {article.readTime}
            </span>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> {formattedDate}
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight mb-6">
            {article.title}
          </h1>

          <div className="flex items-center justify-between pb-8 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400 font-bold">
                <User className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">{article.author}</p>
                <p className="text-xs text-slate-400">TradeGin Research Desk</p>
              </div>
            </div>
          </div>
        </header>

        {/* Cover Image */}
        {article.coverImage && (
          <div className="mb-10 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl">
            <img
              src={article.coverImage}
              alt={article.title}
              className="w-full max-h-[450px] object-cover"
            />
          </div>
        )}

        {/* Content Body */}
        <article className="prose prose-invert prose-emerald max-w-none text-slate-300 leading-relaxed space-y-6">
          {article.content.split("\n\n").map((paragraph, index) => {
            const trimmed = paragraph.trim();
            if (!trimmed) return null;

            if (trimmed.startsWith("### ")) {
              return (
                <h3 key={index} className="text-xl font-bold text-white mt-8 mb-3">
                  {trimmed.replace("### ", "")}
                </h3>
              );
            }
            if (trimmed.startsWith("## ")) {
              return (
                <h2 key={index} className="text-2xl font-bold text-white mt-10 mb-4 pb-2 border-b border-slate-800">
                  {trimmed.replace("## ", "")}
                </h2>
              );
            }
            if (trimmed.startsWith("# ")) {
              return (
                <h1 key={index} className="text-3xl font-black text-white mt-12 mb-4">
                  {trimmed.replace("# ", "")}
                </h1>
              );
            }
            if (trimmed.startsWith("- ")) {
              const items = trimmed.split("\n").map((li) => li.replace(/^-\s+/, ""));
              return (
                <ul key={index} className="list-disc list-inside space-y-2 text-slate-300 my-4">
                  {items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              );
            }

            return (
              <p key={index} className="text-base sm:text-lg text-slate-300 leading-relaxed">
                {trimmed}
              </p>
            );
          })}
        </article>

        {/* Footer CTA */}
        <div className="mt-16 p-8 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="text-lg font-bold text-white">Accelerate Your Market Edge</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Apply these insights with our comprehensive digital trading courses and field guides.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/ebooks"
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700"
            >
              Browse eBooks
            </Link>
            <Link
              href={isCoursesModuleEnabled() ? "/courses" : "/strategies"}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
            >
              {isCoursesModuleEnabled() ? "Explore Courses" : "Explore Strategies"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
