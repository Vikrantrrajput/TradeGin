"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Lock,
  ChevronRight,
  Wallet,
  Sparkles,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { processRazorpayCheckout } from "@/lib/razorpay-client";
import { calculateProductPricing, formatInr, toPaise, fromPaise } from "@/lib/pricing";

export interface PublicEbookDetail {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: number;
  coverImage?: string | null;
  category: { name: string; slug: string };
  featured: boolean;
  whatYouWillLearn: string[];
  chapters: { order: number; title: string }[];
}

export function EbookDetailClient({ ebook }: { ebook: PublicEbookDetail }) {
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const pricing = calculateProductPricing(ebook.price, "EBOOK");
  const isPaid = pricing.originalPricePaise > 0;
  const finalPricePaise = discount
    ? Math.max(0, pricing.sellingPricePaise - toPaise(discount))
    : pricing.sellingPricePaise;
  const finalPrice = fromPaise(finalPricePaise);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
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
    if (!session) {
      router.push(`/login?callbackUrl=/ebooks/${ebook.slug}`);
      return;
    }
    setCheckoutError("");
    setLoading(true);
    await processRazorpayCheckout({
      productId: ebook.id,
      productType: "EBOOK",
      couponCode: discount ? couponCode : undefined,
      productTitle: ebook.title,
      productPrice: ebook.price,
      productSlug: ebook.slug,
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
          <Link href="/" className="hover:text-slate-900 shrink-0">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link href="/ebooks" className="hover:text-slate-900 shrink-0">eBooks</Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-slate-900 font-medium truncate min-w-0 max-w-[200px] sm:max-w-xs">{ebook.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Details (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-10">
            {/* Header Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                  {ebook.category?.name || "eBook"}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" /> {ebook.chapters.length} {ebook.chapters.length === 1 ? "Chapter" : "Chapters"}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
                {ebook.title}
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {ebook.description}
              </p>

              {/* Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Instant Access</div>
                    <div className="text-[11px] text-slate-500">Read in browser</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Protected Reader</div>
                    <div className="text-[11px] text-slate-500">Any device</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Lifetime Updates</div>
                    <div className="text-[11px] text-slate-500">All revisions</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Referral Program</div>
                    <div className="text-[11px] text-slate-500">Earn rewards</div>
                  </div>
                </div>
              </div>
            </div>

            {/* What You Will Learn */}
            {ebook.whatYouWillLearn.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-600" />
                  What You Will Learn
                </h2>

                <div className="space-y-4">
                  {ebook.whatYouWillLearn.map((item, idx) => (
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

            {/* Table of Contents */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Table of Contents
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {ebook.chapters.length} Chapters Included
                </span>
              </div>

              {ebook.chapters.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Structured chapters will appear in your Web Reader immediately after purchase.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {ebook.chapters.map((ch) => (
                    <div key={ch.order} className="py-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center">
                          {ch.order}
                        </span>
                        <span className="text-sm sm:text-base font-semibold text-slate-800">
                          {ch.title}
                        </span>
                      </div>
                      <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Checkout & Sticky Purchase Card (Right 1 col) */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl space-y-6">
              {/* Cover */}
              <div className="relative aspect-[3/2] w-full rounded-2xl bg-gradient-to-br from-slate-900 to-emerald-950 p-6 flex flex-col justify-between overflow-hidden shadow-inner">
                {ebook.coverImage && (
                  <>
                    <Image
                      src={ebook.coverImage}
                      alt={ebook.title}
                      fill
                      className="object-cover opacity-50"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/50" />
                  </>
                )}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    TradeGin Digital Edition
                  </span>
                  <BookOpen className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="relative z-10">
                  <h3 className="text-white font-black text-lg line-clamp-2 leading-tight">
                    {ebook.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">Interactive Protected Web Reader</p>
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
                      Included free • Instant access
                    </p>
                  </>
                )}
              </div>

              {/* Coupon Box */}
              <div className="pt-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter promo coupon code"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="flex-1 min-w-0 px-3 py-2.5 text-xs rounded-xl border border-slate-200 uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                  <p className="text-xs text-rose-500 font-medium mt-1.5">
                    {couponError}
                  </p>
                )}
              </div>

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
                ) : (
                  <>
                    <span>Buy Now &amp; Unlock eBook</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Referral notice */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-start gap-2.5">
                <Wallet className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <p className="text-xs text-emerald-900 leading-snug">
                  <strong>Referral Rewards:</strong> Invite peers with your referral link and earn commissions on eligible purchases.
                </p>
              </div>

              {/* Security info */}
              <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>256-Bit SSL Encrypted Checkout</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Supports UPI, Credit/Debit Cards &amp; NetBanking via Razorpay
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

