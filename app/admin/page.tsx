import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  ShoppingBag,
  Users,
  Wallet,
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  FolderTree,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getDevPurchases, getDevCourses, getDevEbooks } from "@/lib/dev-store";
import { isCoursesModuleEnabled } from "@/lib/features";
import {
  formatCurrencyInr,
  getAdminWithdrawalSummaryFromDb,
  summarizeAdminWithdrawalBuckets,
  type AdminWithdrawalSummary,
} from "@/lib/withdrawal-summary";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const coursesEnabled = isCoursesModuleEnabled();
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/admin");
  }
  if (session.user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  let totalSales = 0;
  let registeredTraders = 0;
  let referralRewardsPaid = 0;
  let pendingWithdrawalsCount = 0;
  let withdrawalSummary: AdminWithdrawalSummary = summarizeAdminWithdrawalBuckets([]);
  let recentOrders: Array<{
    id: string;
    customer: string;
    email: string;
    product: string;
    type: string;
    amount: string;
    date: string;
    status: string;
  }> = [];
  let ebooksCount = 0;
  let coursesCount = 0;
  let strategiesCount = 0;

  try {
    const [salesAgg, userCount, rewardsAgg, reversalsAgg, pendingCount, orders, ebCount, csCount, stCount, wdSummary] = await Promise.all([
      prisma.purchase.aggregate({
        where: { paymentStatus: "PAID" },
        _sum: { finalPrice: true },
      }),
      prisma.user.count({ where: { role: "USER" } }),
      prisma.earningsLedger.aggregate({
        where: { type: "CREDIT" },
        _sum: { amount: true },
      }),
      prisma.earningsLedger.aggregate({
        where: { type: "CREDIT_REVERSAL" },
        _sum: { amount: true },
      }),
      prisma.withdrawal.count({ where: { status: "PENDING" } }),
      prisma.purchase.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, email: true } } },
      }),
      prisma.ebook.count({ where: { active: true } }),
      prisma.course.count({ where: { active: true } }),
      prisma.strategy.count({ where: { active: true } }),
      getAdminWithdrawalSummaryFromDb(),
    ]);

    totalSales = Number(salesAgg._sum.finalPrice || 0);
    registeredTraders = userCount;
    referralRewardsPaid = Math.max(
      0,
      Number(rewardsAgg._sum.amount || 0) - Math.abs(Number(reversalsAgg._sum.amount || 0))
    );
    pendingWithdrawalsCount = pendingCount;
    withdrawalSummary = wdSummary;
    ebooksCount = ebCount;
    coursesCount = csCount;
    strategiesCount = stCount;

    recentOrders = orders.map((o) => ({
      id: o.id,
      customer: o.user?.name || "Customer",
      email: o.user?.email || "customer@tradegin.in",
      product: `${o.productType === "EBOOK" ? "eBook" : o.productType === "STRATEGY" ? "Strategy" : "Masterclass"} (#${o.productId})`,
      type: o.productType,
      amount: `₹${Number(o.finalPrice).toLocaleString("en-IN")}`,
      date: new Date(o.createdAt).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      status: o.paymentStatus,
    }));
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Prisma overview query fallback to dev store:", err);
      const devPurchases = getDevPurchases();
      const paidPurchases = devPurchases.filter((p) => p.paymentStatus === "PAID");
      totalSales = paidPurchases.reduce((sum, p) => sum + p.finalPrice, 0);
      ebooksCount = getDevEbooks().length;
      coursesCount = getDevCourses().length;

      recentOrders = devPurchases.slice(0, 5).map((p) => ({
        id: p.id,
        customer: "Trader",
        email: "trader@example.com",
        product: p.productTitle || `${p.productType} (#${p.productId})`,
        type: p.productType,
        amount: `₹${p.finalPrice.toLocaleString("en-IN")}`,
        date: new Date(p.createdAt).toLocaleDateString("en-IN"),
        status: p.paymentStatus,
      }));
    } else {
      console.error("Admin overview Prisma query failed:", err);
    }
  }

  const stats = [
    {
      label: "Total Store Sales",
      value: `₹${totalSales.toLocaleString("en-IN")}`,
      caption: totalSales > 0 ? "Lifetime settled revenue" : "Ready for first transaction",
      icon: ShoppingBag,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Registered Users",
      value: registeredTraders.toLocaleString("en-IN"),
      caption: registeredTraders > 0 ? "Active trader accounts" : "Ready for signups",
      icon: Users,
      color: "text-blue-600 bg-blue-50",
    },
    {
      label: "Referrals Rewarded",
      value: `₹${referralRewardsPaid.toLocaleString("en-IN")}`,
      caption: "Growth commissions paid",
      icon: Wallet,
      color: "text-amber-600 bg-amber-50",
    },
    {
      label: "Pending Withdrawals",
      value: `${pendingWithdrawalsCount} Requests`,
      caption:
        pendingWithdrawalsCount > 0
          ? `${formatCurrencyInr(withdrawalSummary.pendingAmount)} awaiting approval`
          : "All payouts settled",
      icon: ArrowDownToLine,
      color: pendingWithdrawalsCount > 0 ? "text-rose-600 bg-rose-50" : "text-slate-600 bg-slate-50",
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Store Command Center
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Real-time operations, inventory metrics, order fulfillment ledger, and referral payouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {pendingWithdrawalsCount > 0 ? (
            <Link
              href="/admin/withdrawals"
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
            >
              <ArrowDownToLine className="w-4 h-4" />
              <span>Review Withdrawals ({pendingWithdrawalsCount})</span>
            </Link>
          ) : coursesEnabled ? (
            <Link
              href="/admin/courses"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Manage Courses</span>
            </Link>
          ) : (
            <Link
              href="/admin/strategies"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Manage Strategies</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div
              key={idx}
              className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {s.label}
                </span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${s.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {s.value}
                </div>
                <div className="text-[11px] font-semibold text-slate-400 mt-1">
                  {s.caption}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Withdrawal Payout Summary */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
              Withdrawal Payout Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks settled customer UPI payouts and unresolved requests where funds remain reserved (excluding unrequested wallet balances).
            </p>
          </div>
          <Link
            href="/admin/withdrawals"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-500 shrink-0"
          >
            <span>Open Withdrawal Queue</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Paid
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {formatCurrencyInr(withdrawalSummary.totalPaid)}
            </div>
            <div className="text-[11px] text-emerald-800/80 mt-0.5 font-medium">
              {withdrawalSummary.completedCount} settled PAID withdrawal{withdrawalSummary.completedCount === 1 ? "" : "s"}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Remaining to Be Paid
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1">
              {formatCurrencyInr(withdrawalSummary.remainingToBePaid)}
            </div>
            <div className="text-[11px] text-amber-900/80 mt-0.5 font-medium">
              {withdrawalSummary.outstandingCount} active request{withdrawalSummary.outstandingCount === 1 ? "" : "s"} (Pending, Approved, Initiated / Exception Hold)
            </div>
          </div>
        </div>
      </div>

      {/* Quick Launch & Inventory Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          href="/admin/ebooks"
          className="bg-white p-6 rounded-3xl border border-slate-200/80 hover:border-emerald-300 shadow-sm transition-all group flex items-center justify-between"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-emerald-700 transition-colors">
                Trading eBooks
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{ebooksCount} active publication(s)</p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
        </Link>

        {coursesEnabled ? (
          <Link
            href="/admin/courses"
            className="bg-white p-6 rounded-3xl border border-slate-200/80 hover:border-indigo-300 shadow-sm transition-all group flex items-center justify-between"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm group-hover:text-indigo-700 transition-colors">
                  Video Masterclasses
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{coursesCount} published masterclass(es)</p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
          </Link>
        ) : (
          <Link
            href="/admin/strategies"
            className="bg-white p-6 rounded-3xl border border-slate-200/80 hover:border-indigo-300 shadow-sm transition-all group flex items-center justify-between"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm group-hover:text-indigo-700 transition-colors">
                  Trading Strategies
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{strategiesCount} active playbook(s)</p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
          </Link>
        )}

        <Link
          href="/admin/categories"
          className="bg-white p-6 rounded-3xl border border-slate-200/80 hover:border-purple-300 shadow-sm transition-all group flex items-center justify-between"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <FolderTree className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-purple-700 transition-colors">
                Store Categories
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Taxonomy & commission rates</p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors" />
        </Link>
      </div>

      {/* Recent Orders Section */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Customer Purchases</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live settlement log from Razorpay and test checkout transactions
            </p>
          </div>
          <Link
            href="/admin/orders"
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
          >
            <span>View All Orders</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          {recentOrders.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">No customer orders recorded yet.</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Completed purchases and verified payments will appear here in real time.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                  <th className="py-4 px-6">Customer</th>
                  <th className="py-4 px-6">Product</th>
                  <th className="py-4 px-6">Type</th>
                  <th className="py-4 px-6">Amount</th>
                  <th className="py-4 px-6">Date</th>
                  <th className="py-4 px-6 text-right">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-bold text-slate-900">{ord.customer}</div>
                      <div className="text-[11px] text-slate-400">{ord.email}</div>
                    </td>
                    <td className="py-4 px-6 text-slate-700 font-medium">{ord.product}</td>
                    <td className="py-4 px-6">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ord.type === "COURSE"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {ord.type}
                      </span>
                    </td>
                    <td className="py-4 px-6 font-black text-slate-900">{ord.amount}</td>
                    <td className="py-4 px-6 text-slate-500">{ord.date}</td>
                    <td className="py-4 px-6 text-right">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          ord.status === "PAID"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
