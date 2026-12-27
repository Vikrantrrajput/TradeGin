"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  Wallet,
  Sparkles,
  FileText,
  Target,
  BarChart3,
  Lock,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { processRazorpayCheckout } from "@/lib/razorpay-client";
import { calculateProductPricing, formatInr, toPaise, fromPaise } from "@/lib/pricing";

export interface PublicStrategyDetail {
  id: string;
  title: string;
  slug: string;
  category: string;
  winRate: string;
  riskReward: string;
  market: string;
  description: string;
  rules: string[];
  whatYouWillLearn: string[];
  difficulty: string;
  price: number;
  coverImage: string | null;
  pages: number | null;
  hasPdf: boolean;
  featured: boolean;
}

export function StrategyDetailClient({ strategy }: { strategy: PublicStrategyDetail }) {
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const pricing = calculateProductPricing(strategy.price, "STRATEGY");
  const isPaid = pricing.originalPricePaise > 0;
  const finalPricePaise = discount
    ? Math.max(0, pricing.sellingPricePaise - toPaise(discount))
    : pricing.sellingPricePaise;
  const finalPrice = fromPaise(finalPricePaise);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || !isPaid) return;
    setCouponError("");
    setDiscount(null);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode, orderAmount: pricing.sellingPriceInr }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDiscount(data.discountAmount);
      } else {
        setCouponError(data.error || "Invalid or expired coupon code");
      }
    } catch {
      setCouponError("Unable to validate coupon right now. Please try again.");
    }
  };

  const handleCheckout = async () => {
    if (!isPaid) {
      if (!session) {
        router.push(`/login?callbackUrl=/dashboard/library/strategy/${strategy.id}`);
      } else {
        router.push(`/dashboard/library/strategy/${strategy.id}`);
      }
      return;
    }

    if (!session) {
      router.push(`/login?callbackUrl=/strategies/${strategy.slug}`);
      return;
    }
    setCheckoutError("");
    setLoading(true);
    await processRazorpayCheckout({
      productId: strategy.id,
      productType: "STRATEGY",
      couponCode: discount ? couponCode : undefined,
      productTitle: strategy.title,
      productPrice: strategy.price,
      productSlug: strategy.slug,
      onSuccess: (redirectUrl) => {
        router.push(redirectUrl);
      },
      onError: (errMessage) => {
        setCheckoutError(errMessage);
        setLoading(false);
      },
      onClose: () => {
        setLoading(false);
      },
    });
  };

  return (
    <div className="bg-slate-50 min-h-screen py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-slate-500 mb-6 sm:mb-8">
          <Link href="/" className="hover:text-slate-900 shrink-0">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link href="/strategies" className="hover:text-slate-900 shrink-0">
            Strategies
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-slate-900 font-medium truncate min-w-0 max-w-[200px] sm:max-w-xs">
            {strategy.title}
          </span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Details (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                  {strategy.category}
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                  {strategy.difficulty}
                </span>
                {strategy.hasPdf && (
                  <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    {strategy.pages ? `${strategy.pages}-Page PDF Playbook` : "Protected PDF Playbook"}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
                {strategy.title}
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {strategy.description}
              </p>

              {/* Key Trading Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Win Rate</div>
                    <div className="text-xs font-bold text-slate-900">{strategy.winRate}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Risk : Reward</div>
                    <div className="text-xs font-bold text-slate-900">{strategy.riskReward}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Market</div>
                    <div className="text-xs font-bold text-slate-900">{strategy.market}</div>
                  </div>
                </div>
              </div>
            </div>

            {strategy.whatYouWillLearn.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-600" />
                  What This Playbook Covers
                </h2>

                <div className="space-y-4">
                  {strategy.whatYouWillLearn.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="text-slate-700 text-sm sm:text-base leading-relaxed">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {strategy.rules.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    Core Strategy Framework
                  </h2>
                  <span className="text-xs font-semibold text-slate-500">
                    {strategy.rules.length} {strategy.rules.length === 1 ? "Rule" : "Rules"}
                  </span>
                </div>

                {isPaid ? (
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-xs text-slate-600">
                    <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      Full execution rules and complete chart playbook unlock immediately in your Library after purchase.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {strategy.rules.map((rule, idx) => (
                      <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-sm text-slate-800 leading-relaxed">{rule}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Checkout Card (Right 1 col) */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl space-y-6">
              {/* Cover */}
              <div className="relative aspect-[3/2] w-full rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 p-6 flex flex-col justify-between overflow-hidden shadow-inner">
                {strategy.coverImage && (
                  <>
                    <Image
                      src={strategy.coverImage}
                      alt={strategy.title}
                      fill
                      className="object-cover opacity-55"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/50" />
                  </>
                )}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    TradeGin Strategy Playbook
                  </span>
                  <TrendingUp className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="relative z-10">
                  <h3 className="text-white font-black text-lg line-clamp-2 leading-tight">
                    {strategy.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    {strategy.hasPdf ? "Interactive Protected Web PDF Reader" : "Structured Strategy Playbook"}
                  </p>
                </div>
              </div>

              {/* Price Display */}
              <div className="pt-2">
                {isPaid ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-3xl sm:text-4xl font-black text-slate-900">
                        {formatInr(finalPrice)}
                      </span>
                      {(pricing.hasAutomaticDiscount || (discount !== null && discount > 0)) && (
                        <span className="text-base text-slate-400 line-through font-medium">
                          {formatInr(pricing.originalPriceInr)}
                        </span>
                      )}
                      {pricing.hasAutomaticDiscount && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-extrabold uppercase">
                          10% OFF
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                      One-time payment • Lifetime library access
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-3xl sm:text-4xl font-black text-emerald-600">Free</div>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                      Included in free community resources
                    </p>
                  </>
                )}
              </div>

              {/* Coupon Box (paid only) */}
              {isPaid && (
                <div className="pt-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter promo coupon code"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      className="flex-1 min-w-0 px-3 py-2.5 text-xs rounded-xl border border-slate-200 uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      onClick={handleApplyCoupon}
                      type="button"
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                  {discount !== null && discount > 0 && (
                    <p className="text-xs text-emerald-600 font-semibold mt-1.5 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Coupon applied: {formatInr(discount)} extra off!
                    </p>
                  )}
                  {couponError && (
                    <p className="text-xs text-rose-500 font-medium mt-1.5">{couponError}</p>
                  )}
                </div>
              )}

              {checkoutError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {checkoutError}
                </div>
              )}

              {/* CTA Button */}
              <button
                onClick={handleCheckout}
                disabled={loading}
                className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-75 text-slate-950 font-black text-base shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Processing...</span>
                ) : isPaid ? (
                  <>
                    <span>Buy Now &amp; Unlock Strategy</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>{strategy.hasPdf ? "Open Strategy PDF" : "View Strategy"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {isPaid && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-start gap-2.5">
                  <Wallet className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <p className="text-xs text-emerald-900 leading-snug">
                    <strong>Referral Rewards:</strong> Invite peers with your referral link and earn commissions on eligible purchases.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>256-bit Secured Razorpay Checkout</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
