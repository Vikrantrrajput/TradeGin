import Link from "next/link";
import { TrendingUp, ShieldCheck, Sparkles } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-50 font-sans">
      {/* Left Column: Form Container */}
      <div className="flex flex-col justify-between p-4 sm:p-12 lg:p-16">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 group">
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white group-hover:bg-emerald-700 transition-colors shadow-sm">
              <TrendingUp className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-xl text-slate-900 tracking-tight">
              Trade<span className="text-emerald-600">Gin</span>
            </span>
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto my-8 sm:my-12">
          {children}
        </div>

        <div className="text-xs text-slate-400 text-center">
          &copy; {new Date().getFullYear()} TradeGin. All rights reserved.
        </div>
      </div>

      {/* Right Column: Hero / Social Proof (hidden on small devices) */}
      <div className="hidden lg:flex flex-col justify-between p-16 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white relative overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-500/20 blur-[120px] rounded-full pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Learn • Trade • Win
          </span>
          <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>100% Practical & Beginner-Friendly</span>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> Institutional Trading Education
          </div>
          <h2 className="text-4xl font-black leading-tight tracking-tight">
            Stop Guessing. Start Trading With Mathematical Precision.
          </h2>
          <p className="text-slate-300 text-base leading-relaxed">
            Gain immediate access to bestselling eBooks on price action, video masterclasses on options Greeks, and an instant-payout referral wallet.
          </p>

          <div className="pt-4 space-y-3">
            <div className="flex items-center gap-3 text-sm text-slate-200">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Lifetime access to all future editions and updates</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-200">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Earn ₹100–₹200 per friend with instant UPI withdrawals</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-200">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Interactive distraction-free reader and 1080p video player</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 p-5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
          <p className="text-xs text-slate-300 italic">
            &ldquo;TradeGin completely transformed how I analyze Bank Nifty. The price action and liquidity concepts alone saved me thousands in unnecessary stop-loss hits.&rdquo;
          </p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="font-bold text-white">Vikram S.</span>
            <span className="text-emerald-400">Full-Time Index Trader, Mumbai</span>
          </div>
        </div>
      </div>
    </div>
  );
}
