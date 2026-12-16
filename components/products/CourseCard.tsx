import Link from "next/link";
import Image from "next/image";
import { GraduationCap, Star, ArrowRight, PlayCircle, Clock } from "lucide-react";

export interface CourseCardProps {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  price: number;
  thumbnail?: string | null;
  category?: { name: string; slug: string } | null;
  featured?: boolean;
  lessonCount?: number;
  duration?: string;
}

export function CourseCard({
  title,
  slug,
  shortDescription,
  price,
  thumbnail,
  category,
  featured,
  lessonCount = 14,
  duration = "6.5 hrs",
}: CourseCardProps) {
  return (
    <div className="group relative flex flex-col bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden">
      {/* Thumbnail */}
      <div className="relative aspect-video w-full bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 overflow-hidden flex items-center justify-center">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt={title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-4 border border-indigo-500/20 bg-slate-900/60 backdrop-blur-sm">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-3">
              <GraduationCap className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-1">
              Video Masterclass
            </span>
            <span className="text-sm font-bold text-white line-clamp-2 px-2">
              {title}
            </span>
          </div>
        )}

        {/* Play Icon Overlay */}
        <div className="absolute inset-0 bg-slate-950/20 group-hover:bg-slate-950/40 transition-colors flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-white/90 group-hover:bg-white text-indigo-600 flex items-center justify-center shadow-lg transform group-hover:scale-110 transition-transform">
            <PlayCircle className="w-7 h-7" />
          </div>
        </div>

        {/* Badges */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap gap-1.5 z-10 pointer-events-none">
          {category && (
            <span className="px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-full bg-slate-900/80 text-white backdrop-blur-md border border-white/10 truncate max-w-[160px] sm:max-w-none">
              {category.name}
            </span>
          )}
          {featured && (
            <span className="px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-full bg-amber-500/90 text-slate-950 backdrop-blur-md">
              Featured
            </span>
          )}
        </div>

        <div className="absolute bottom-3 right-3 z-10">
          <span className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full bg-black/70 text-white backdrop-blur-md">
            <Clock className="w-3.5 h-3.5" /> {duration}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-2">
          <span className="flex items-center gap-1 text-amber-500 font-semibold">
            <Star className="w-3.5 h-3.5 fill-current" /> 4.95
          </span>
          <span>•</span>
          <span>{lessonCount} Lessons</span>
          <span>•</span>
          <span>Full Lifetime Access</span>
        </div>

        <h3 className="text-lg font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1 mb-2">
          <Link href={`/courses/${slug}`}>
            <span className="absolute inset-0" aria-hidden="true" />
            {title}
          </Link>
        </h3>

        <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1">
          {shortDescription}
        </p>

        {/* Price & Action */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-auto">
          <div>
            <div className="text-xs text-slate-500 font-medium">Full Course Pass</div>
            <div className="text-xl font-black text-slate-900">
              ₹{Number(price).toLocaleString("en-IN")}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold group-hover:bg-indigo-600 transition-colors">
            Start Learning <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
