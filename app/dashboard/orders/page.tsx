"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  BookOpen,
  GraduationCap,
  CheckCircle2,
  Clock,
  ArrowRight,
  Loader2,
  Tag,
  Receipt,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { COURSES_ENABLED } from "@/lib/features";

interface OrderItem {
  id: string;
  productId: string;
  productType: "EBOOK" | "COURSE" | "STRATEGY";
  productTitle: string;
  productSlug: string;
  productThumbnail: string | null;
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
  refundedAmount: number;
  couponCode: string | null;
  paymentStatus: "PAID" | "PENDING" | "FAILED" | "REFUNDED";
  razorpayPaymentId: string | null;
  razorpayOrderId: string | null;
  createdAt: string;
  refundedAt: string | null;
}

export default function UserOrdersPage() {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOrders() {
      try {
        const res = await fetch("/api/user/orders");
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      } catch (err) {
        console.error("Failed to load orders:", err);
      } finally {
        setLoading(false);
      }
    }
    loadOrders();
  }, []);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">
            <Receipt className="w-3.5 h-3.5" /> Billing & Order History
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            My Orders & Receipts
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Access your transaction history, payment IDs, applied coupons, and official purchase records.
          </p>
        </div>

        <Link
          href="/dashboard/library"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition-all shrink-0"
        >
          <BookOpen className="w-4 h-4" /> Go to My Library
        </Link>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/80">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-600 mb-3" />
          <p className="text-sm font-semibold text-slate-500">Loading your purchase history...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/80 shadow-sm max-w-xl mx-auto my-8">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">No Orders Found</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mb-6">
            You haven&apos;t completed any digital purchases yet. Explore our library of trading eBooks and {COURSES_ENABLED ? "courses" : "strategies"}!
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/ebooks"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
            >
              <BookOpen className="w-4 h-4" /> Browse eBooks
            </Link>
            <Link
              href={COURSES_ENABLED ? "/courses" : "/strategies"}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
            >
              {COURSES_ENABLED ? (
                <>
                  <GraduationCap className="w-4 h-4" /> Explore Courses
                </>
              ) : (
                <>
                  <TrendingUp className="w-4 h-4" /> Explore Strategies
                </>
              )}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const dateStr = new Date(order.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
            const timeStr = new Date(order.createdAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm hover:border-slate-300 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6"
              >
                {/* Left: Product Info */}
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200/60 font-bold">
                    {order.productType === "EBOOK" ? (
                      <BookOpen className="w-6 h-6 text-emerald-600" />
                    ) : order.productType === "STRATEGY" ? (
                      <TrendingUp className="w-6 h-6 text-indigo-600" />
                    ) : (
                      <GraduationCap className="w-6 h-6 text-indigo-600" />
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        {order.productType}
                      </span>
                      <span className="text-xs text-slate-400">
                        {dateStr} at {timeStr}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 mb-1">
                      {order.productTitle}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-500 font-mono">
                      {order.razorpayPaymentId && (
                        <span className="break-all">Txn: {order.razorpayPaymentId}</span>
                      )}
                      {order.couponCode && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-sans font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          <Tag className="w-3 h-3" /> {order.couponCode} (-₹{order.discountAmount})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Price & Status & Actions */}
                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <div className="text-left lg:text-right">
                    <div className="text-xs text-slate-400">Amount Paid</div>
                    <div className="text-lg font-black text-slate-900">
                      ₹{order.finalPrice.toLocaleString("en-IN")}
                    </div>
                    {order.discountAmount > 0 && (
                      <div className="text-xs text-slate-400 line-through">
                        ₹{order.originalPrice.toLocaleString("en-IN")}
                      </div>
                    )}
                  </div>

                  <div>
                    {order.paymentStatus === "PAID" && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Successful
                      </span>
                    )}
                    {order.paymentStatus === "REFUNDED" && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        <RotateCcw className="w-3.5 h-3.5" /> Refunded (₹{order.refundedAmount})
                      </span>
                    )}
                    {order.paymentStatus === "PENDING" && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                        <Clock className="w-3.5 h-3.5" /> Pending
                      </span>
                    )}
                  </div>

                  {order.paymentStatus === "PAID" && (
                    <div className="shrink-0">
                      {order.productType === "EBOOK" ? (
                        <Link
                          href={`/dashboard/library/ebook/${order.productId}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" /> Read eBook
                        </Link>
                      ) : order.productType === "STRATEGY" ? (
                        <Link
                          href={`/dashboard/library/strategy/${order.productId}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                        >
                          <TrendingUp className="w-3.5 h-3.5" /> Read Strategy
                        </Link>
                      ) : (
                        <Link
                          href={`/dashboard/courses/${order.productId}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                        >
                          <GraduationCap className="w-3.5 h-3.5" /> Watch Course
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

