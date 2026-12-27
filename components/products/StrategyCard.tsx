import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, ArrowRight, Zap, FileText } from "lucide-react";
import { calculateProductPricing, formatInr } from "@/lib/pricing";

export interface StrategyCardProps {
  id: string;
  title: string;
  slug: string;
  category: string;
  winRate?: string | null;
  riskReward?: string | null;
  market?: string | null;
  description: string;
  rules: string[];
  difficulty?: "Beginner" | "Intermediate" | "Advanced";
  price?: number;
  coverImage?: string | null;
  hasPdf?: boolean;
  pages?: number | null;
}

export function StrategyCard({
  title,
  slug,
  category,
  winRate,
  riskReward,
  market,
  description,
  rules,
  difficulty = "Intermediate",
  price = 0,
  coverImage,
  hasPdf = false,
  pages,
}: StrategyCardProps) {
  const pricing = calculateProductPricing(Number(price), "STRATEGY");
  const isPaid = pricing.originalPricePaise > 0;

  return (
    <div className="group relative flex flex-col bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-xl hover:border-emerald-300 transition-all duration-300 hover:-translate-y-1 overflow-hidden">
      {/* Cover Image Banner (if uploaded) */}
      {coverImage && (
        <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
          <Image
            src={coverImage}
            alt={title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </div>
      )}

      {/* Top Banner & Tags */}
      <div className="p-6 pb-4 border-b border-slate-100 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-bold uppercase tracking-wider border border-emerald-500/30">
            <Zap className="w-3 h-3" /> {category}
          </span>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            {difficulty}
          </span>
        </div>

        <h3 className="text-xl font-black text-white group-hover:text-emerald-400 transition-colors leading-snug">
          <Link href={`/strategies/${slug}`}>
            <span className="hover:underline">{title}</span>
          </Link>
        </h3>

        <div className="mt-4 grid grid-cols-2 gap-2 py-2.5 px-3 rounded-2xl bg-white/5 border border-white/10 text-center">
          <div className="pr-2">
            <span className="text-[10px] uppercase font-semibold text-slate-400 block">Win Rate</span>
            <span className="text-sm font-black text-emerald-400">{winRate || "Rule-Based"}</span>
          </div>
          <div className="border-l border-white/10 pl-2">
            <span className="text-[10px] uppercase font-semibold text-slate-400 block">Risk : Reward</span>
            <span className="text-sm font-black text-cyan-400">{riskReward || "Dynamic"}</span>
          </div>
        </div>
      </div>

      {/* Body Details */}
      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 mb-2">
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
              Market: {market || "Equities & Indices"}
            </span>
            {hasPdf && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                <FileText className="w-3 h-3" />
                {pages ? `${pages}p PDF` : "Protected PDF"}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
            {description}
          </p>
        </div>

        {/* Strategy Execution Checkpoints */}
        {rules && rules.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Execution Rules:
            </span>
            {rules.slice(0, 3).map((rule, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{rule}</span>
              </div>
            ))}
          </div>
        )}

        {/* Price & Action */}
        <div className="pt-3 border-t border-slate-100 space-y-3 mt-auto">
          <div>
            <div className="text-xs text-slate-500 font-medium">
              {isPaid ? "One-time payment" : "Community Access"}
            </div>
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

          <Link
            href={`/strategies/${slug}`}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors group-hover:bg-emerald-600"
          >
            <span>
              {isPaid ? "Unlock Strategy Playbook" : hasPdf ? "View PDF Strategy" : "Master This Setup"}
            </span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </div>
    </div>
  );
}
