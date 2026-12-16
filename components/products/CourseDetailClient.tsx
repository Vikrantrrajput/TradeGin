"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  PlayCircle,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Layers,
  Lock,
  ChevronRight,
  Wallet,
  Sparkles,
  ArrowRight,
  Video,
  Award,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { processRazorpayCheckout } from "@/lib/razorpay-client";

export interface PublicCourseDetail {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: number;
  category: { name: string; slug: string };
  featured: boolean;
  duration: string;
  lessons: {
    id: string;
    title: string;
    duration: string;
    isFree: boolean;
    lessonOrder: number;
  }[];
}

export function CourseDetailClient({ course }: { course: PublicCourseDetail }) {
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const finalPrice = discount ? Math.max(0, course.price - discount) : course.price;
  const lessonsCount = course.lessons.length;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponError("");
    setDiscount(null);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode, orderAmount: course.price }),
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
      router.push(`/login?callbackUrl=/courses/${course.slug}`);
      return;
    }
    setCheckoutError("");
    setLoading(true);
    await processRazorpayCheckout({
      productId: course.id,
      productType: "COURSE",
      couponCode: discount ? couponCode : undefined,
      productTitle: course.title,
      productPrice: course.price,
      productSlug: course.slug,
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
          <Link href="/courses" className="hover:text-slate-900 shrink-0">Courses</Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-slate-900 font-medium truncate min-w-0 max-w-[200px] sm:max-w-xs">{course.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Details (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-10">
            {/* Header Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                  {course.category?.name || "Masterclass"}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {course.duration}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Video className="w-3.5 h-3.5" /> {lessonsCount} {lessonsCount === 1 ? "Lesson" : "Lessons"}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
                {course.title}
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {course.description}
              </p>

              {/* Feature Highlights */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Video Modules</div>
                    <div className="text-[11px] text-slate-500">Protected player</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Step-by-Step</div>
                    <div className="text-[11px] text-slate-500">Progress tracked</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Self-Paced</div>
                    <div className="text-[11px] text-slate-500">Learn anytime</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Referral Program</div>
                    <div className="text-[11px] text-slate-500">Earn commissions</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Course Overview */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                Course Highlights
              </h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                {course.shortDescription || course.description}
              </p>
            </div>

            {/* Curriculum Breakdown */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    Course Curriculum
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {lessonsCount} {lessonsCount === 1 ? "Lesson" : "Lessons"} • {course.duration}
                  </p>
                </div>
              </div>

              {course.lessons.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Curriculum lessons will be available in your Course Player immediately after enrollment.
                </p>
              ) : (
                <div className="border border-slate-200/80 rounded-2xl overflow-hidden">
                  <div className="bg-slate-50/80 px-5 py-3.5 border-b border-slate-200/80 font-bold text-slate-900 text-sm sm:text-base flex items-center justify-between">
                    <span>Course Lessons</span>
                    <span className="text-xs font-medium text-slate-500">
                      {lessonsCount} lessons
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 bg-white">
                    {course.lessons.map((ls) => (
                      <div key={ls.id} className="px-5 py-3 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                        <div className="flex items-center gap-3">
                          <PlayCircle className={`w-4 h-4 ${ls.isFree ? "text-emerald-600" : "text-slate-400"}`} />
                          <span className="text-sm font-medium text-slate-800">
                            {ls.title}
                          </span>
                          {ls.isFree && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Free Preview
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-400">{ls.duration}</span>
                          {!ls.isFree && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Purchase Card (Right 1 col) */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl space-y-6">
              {/* Video Header Card */}
              <div className="relative aspect-video w-full rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 flex flex-col justify-between overflow-hidden shadow-inner">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                    Video Masterclass
                  </span>
                  <GraduationCap className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="text-center my-auto">
                  <div className="w-14 h-14 rounded-full bg-white/90 text-indigo-600 flex items-center justify-center mx-auto shadow-lg">
                    <PlayCircle className="w-8 h-8" />
                  </div>
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm line-clamp-1">
                    {course.title}
                  </h3>
                </div>
              </div>

              {/* Price Display */}
              <div className="pt-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900">
                    ₹{finalPrice.toLocaleString("en-IN")}
                  </span>
                  {discount && (
                    <span className="text-base text-slate-400 line-through font-medium">
                      ₹{course.price.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Full Course Pass • Lifetime access with all updates
                </p>
              </div>

              {/* Coupon Box */}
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
                    <CheckCircle2 className="w-3.5 h-3.5" /> Coupon applied: ₹{discount} off!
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
                className="w-full py-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-75 text-white font-black text-base shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Enrolling...</span>
                ) : (
                  <>
                    <span>Enroll Now &amp; Start Watching</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Referral notice */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-start gap-2.5">
                <Wallet className="w-4 h-4 text-indigo-700 mt-0.5 shrink-0" />
                <p className="text-xs text-indigo-950 leading-snug">
                  <strong>Referral Program:</strong> Earn commissions when friends sign up with your link and purchase eligible products.
                </p>
              </div>

              {/* Security info */}
              <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Secure Checkout via Razorpay</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Access granted automatically to your TradeGin Dashboard
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

