"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CheckCircle,
  Lock,
  Loader2,
  FileText,
  TrendingUp,
} from "lucide-react";
import { ContentProtectionShield } from "@/components/security/ContentProtectionShield";
import { ProtectedPdfViewer } from "@/components/reader/ProtectedPdfViewer";

interface LoadedStrategy {
  id: string;
  title: string;
  slug: string;
  category: string;
  timeframe: string;
  winRate: string;
  riskReward: string;
  market: string;
  description: string;
  rules: string[];
  hasPdf: boolean;
}

export default function StrategyReaderPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session, status } = useSession();
  const strategyId = (params?.id as string) || "";

  const [isEntitled, setIsEntitled] = useState<boolean | null>(null);
  const [strategy, setStrategy] = useState<LoadedStrategy | null>(null);
  const [viewMode, setViewMode] = useState<"pdf" | "rules">("pdf");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/dashboard/library/strategy/${strategyId}`);
      return;
    }

    async function loadStrategyContent() {
      if (!strategyId) return;
      try {
        const res = await fetch(`/api/user/strategies/${strategyId}`, {
          cache: "no-store",
        });

        if (res.status === 401) {
          router.push(`/login?callbackUrl=/dashboard/library/strategy/${strategyId}`);
          return;
        }

        if (res.status === 403 || !res.ok) {
          setIsEntitled(false);
          setStrategy(null);
          return;
        }

        const data = await res.json();
        if (data.success && data.strategy) {
          setIsEntitled(true);
          setStrategy(data.strategy);
          setViewMode(data.strategy.hasPdf ? "pdf" : "rules");
        } else {
          setIsEntitled(false);
          setStrategy(null);
        }
      } catch (err) {
        console.error("Failed to load protected strategy content:", err);
        setIsEntitled(false);
        setStrategy(null);
      } finally {
        setIsLoading(false);
      }
    }

    if (session?.user) {
      loadStrategyContent();
    }
  }, [session, status, strategyId, router]);

  if (isLoading || isEntitled === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 text-center text-white">
        <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
        <h2 className="text-base font-bold text-slate-300">Verifying Strategy Access...</h2>
        <p className="text-xs text-slate-500 mt-1">Checking secure server-side purchase entitlement.</p>
      </div>
    );
  }

  if (isEntitled === false || !strategy) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md bg-slate-950 p-8 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/30">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black mb-2">Access Locked</h2>
          <p className="text-sm text-slate-400 mb-6">
            You have not yet purchased this trading strategy. Complete checkout to unlock the protected strategy PDF reader.
          </p>
          <Link
            href="/strategies"
            className="inline-flex items-center justify-center w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors"
          >
            Browse Trading Strategies
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ContentProtectionShield contentTitle={strategy.title}>
      <div className="bg-slate-50 min-h-screen flex flex-col">
        {/* Top Reader Bar */}
        <header className="bg-white border-b border-slate-200 px-3 sm:px-8 py-3 flex items-center justify-between gap-2 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
            <Link
              href="/dashboard/library?tab=strategies"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors shrink-0 py-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Exit Reader</span>
            </Link>
            <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-xs font-semibold text-slate-900 truncate min-w-0">
                {strategy.title}
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200 shrink-0">
            <CheckCircle className="w-3 h-3" /> Unlocked
          </span>
        </header>

        <main className="flex-1 max-w-4xl mx-auto px-3 sm:px-8 py-6 sm:py-10 w-full">
          {strategy.hasPdf && strategy.rules.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode("pdf")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                  viewMode === "pdf"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Protected Strategy PDF
              </button>
              <button
                type="button"
                onClick={() => setViewMode("rules")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                  viewMode === "rules"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" /> Execution Rules ({strategy.rules.length})
              </button>
            </div>
          )}

          {strategy.hasPdf && viewMode === "pdf" ? (
            <ProtectedPdfViewer
              ebookId={strategy.id}
              ebookTitle={strategy.title}
              apiBasePath="/api/user/strategies"
            />
          ) : (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  {strategy.category} • {strategy.market} • {strategy.timeframe}
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                  {strategy.title}
                </h1>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  {strategy.description}
                </p>
              </div>

              {strategy.rules.length > 0 ? (
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                    Execution Checklist
                  </h2>
                  <ol className="space-y-2.5">
                    {strategy.rules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-sm text-slate-700">
                        <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="pt-0.5">{rule}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Switch to Protected Strategy PDF above to view this playbook.
                </p>
              )}
            </div>
          )}
        </main>
      </div>
    </ContentProtectionShield>
  );
}
