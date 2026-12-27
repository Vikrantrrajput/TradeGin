import Link from "next/link";
import Image from "next/image";
import { BookOpen, Star, ArrowRight, ShieldCheck } from "lucide-react";
import { calculateProductPricing, formatInr } from "@/lib/pricing";

export interface EbookCardProps {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  price: number;
  coverImage?: string | null;
  category?: { name: string; slug: string } | null;
  featured?: boolean;
  chapterCount?: number;
}

export function EbookCard({
  title,
  slug,
  shortDescription,
  price,
  coverImage,
  category,
  featured,
  chapterCount = 8,
}: EbookCardProps) {
  const pricing = calculateProductPricing(Number(price), "EBOOK");
  const isPaid = pricing.originalPricePaise > 0;

  return (
    <div className="group relative flex flex-col bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden">
      {/* Top Banner / Image Area */}
      <div className="relative aspect-[4/3] w-full bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 overflow-hidden flex items-center justify-center p-6">
        {coverImage ? (
          <Image
            src={coverImage}
            alt={title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-4 border border-emerald-500/20 rounded-xl bg-slate-900/60 backdrop-blur-sm">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-3">
              <BookOpen className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
              Trading eBook
            </span>
            <span className="text-sm font-bold text-white line-clamp-2 px-2">
              {title}
            </span>
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10 pointer-events-none">
          <div className="flex flex-wrap gap-1.5 min-w-0">
            {category && (
              <span className="px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-full bg-slate-900/80 text-white backdrop-blur-md border border-white/10 truncate max-w-[140px] sm:max-w-none">
                {category.name}
              </span>
            )}
            {featured && (
              <span className="px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-full bg-amber-500/90 text-slate-950 backdrop-blur-md">
                Featured
              </span>
            )}
          </div>

          <span className="flex items-center gap-1 px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-full bg-emerald-500/90 text-white backdrop-blur-md shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" /> Instant Access
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-2">
          <span className="flex items-center gap-1 text-amber-500 font-semibold">
            <Star className="w-3.5 h-3.5 fill-current" /> 4.9
          </span>
          <span>•</span>
          <span>{chapterCount} Chapters</span>
          <span>•</span>
          <span>PDF + Web Reader</span>
        </div>

        <h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-600 transition-colors line-clamp-1 mb-2">
          <Link href={`/ebooks/${slug}`}>
            <span className="absolute inset-0" aria-hidden="true" />
            {title}
          </Link>
        </h3>

        <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1">
          {shortDescription}
        </p>

        {/* Price & Action */}
        <div className="flex items-end justify-between gap-2 pt-3 border-t border-slate-100 mt-auto">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-medium">One-time payment</div>
            {isPaid ? (
              <div className="mt-0.5 space-y-0.5">
                {pricing.hasAutomaticDiscount && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-400 line-through font-medium">
                      {formatInr(pricing.originalPriceInr)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-extrabold tracking-wide uppercase">
                      10% OFF
                    </span>
                  </div>
                )}
                <div className="text-xl font-black text-slate-900">
                  {formatInr(pricing.sellingPriceInr)}
                </div>
              </div>
            ) : (
              <div className="text-xl font-black text-emerald-600 mt-0.5">Free</div>
            )}
          </div>
          <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold group-hover:bg-emerald-600 transition-colors shrink-0">
            View eBook <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
