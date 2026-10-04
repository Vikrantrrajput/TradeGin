import Link from "next/link";
import { TrendingUp, ShieldCheck, Target, Users, BookOpen, Award, CheckCircle } from "lucide-react";

export const metadata = {
  title: "About Us — TradeGin",
  description: "Learn about TradeGin's mission to bring transparent, practical trading education to Indian market participants.",
};

export default function AboutPage() {
  return (
    <div className="bg-slate-50 min-h-screen py-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-4">
            <TrendingUp className="w-3.5 h-3.5" /> OUR MISSION & VISION
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Demystifying Financial Markets for Everyday Traders
          </h1>
          <p className="text-slate-600 text-lg mt-4 leading-relaxed">
            TradeGin was founded on a simple conviction: 90% of retail traders don&apos;t fail because markets are rigged — they fail because they are handed lagging indicators, toxic emotional habits, and zero risk discipline.
          </p>
        </div>

        {/* Story Section */}
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/80 shadow-sm mb-12 space-y-6">
          <h2 className="text-2xl font-bold text-slate-900">
            From Frustrated Retailers to Systematic Operators
          </h2>
          <p className="text-slate-600 leading-relaxed">
            In India&apos;s rapidly growing capital markets, millions of new demat accounts are opened every year. Unfortunately, the educational ecosystem has been dominated by dubious tip channels, fake P&L screenshots, and get-rich-quick gambles.
          </p>
          <p className="text-slate-600 leading-relaxed">
            TradeGin was engineered to be the exact opposite: an institutionally grounded, mathematics-backed educational home. We teach pure price action, auction market theory, option Greeks hedging, and risk mathematics that withstand volatile market conditions.
          </p>
        </div>

        {/* Core Values */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
          <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-5">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Uncompromising Truth</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              We never promise guaranteed profits or secret holy grails. Trading is a game of statistics, probability, and rigorous risk control.
            </p>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-5">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Pure Price Delivery</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              We eliminate clutter. You will understand where liquidity rests, why institutions accumulate, and how smart money operates.
            </p>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center mb-5">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Community Growth</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Through our transparent referral rewards program, we share platform value with the active traders who help educate their peers.
            </p>
          </div>
        </div>

        {/* Disclaimer / Regulatory */}
        <div className="bg-slate-900 text-slate-300 rounded-3xl p-8 sm:p-10 border border-slate-800">
          <h3 className="text-lg font-bold text-white mb-2">SEBI Regulatory Notice & Educational Disclaimer</h3>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-400">
            TradeGin is purely an educational platform. TradeGin is NOT a SEBI registered investment advisor, research analyst, or portfolio manager. All eBooks, courses, videos, and study materials provided on this platform are for educational and training purposes only. Trading in equities, derivatives (futures & options), and commodities involves substantial risk of loss. Always consult a certified financial planner before deploying real capital.
          </p>
        </div>
      </div>
    </div>
  );
}
