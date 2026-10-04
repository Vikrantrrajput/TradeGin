import Link from "next/link";
import {
  ShoppingBag,
  Users,
  Wallet,
  ArrowDownToLine,
  ArrowUpRight,
  TrendingUp,
  BookOpen,
  GraduationCap,
  Tag,
  AlertCircle,
} from "lucide-react";

export default function AdminOverviewPage() {
  const stats = [
    { label: "Total Platform Sales", value: "₹4,82,500", change: "+14.2% this month", icon: ShoppingBag, color: "text-emerald-600 bg-emerald-50" },
    { label: "Registered Traders", value: "1,428", change: "+86 this week", icon: Users, color: "text-blue-600 bg-blue-50" },
    { label: "Referral Rewards Distributed", value: "₹52,400", change: "420 conversions", icon: Wallet, color: "text-amber-600 bg-amber-50" },
    { label: "Pending Withdrawals", value: "2 Requests (₹1,400)", change: "Requires review", icon: ArrowDownToLine, color: "text-rose-600 bg-rose-50" },
  ];

  const recentOrders = [
    {
      id: "ord-883",
      customer: "Aditya Verma",
      email: "aditya.v@gmail.com",
      product: "Mastering Price Action Trading",
      type: "EBOOK",
      amount: "₹499",
      date: "04 Oct 2026, 02:15 PM",
      status: "PAID",
    },
    {
      id: "ord-882",
      customer: "Rohit Deshmukh",
      email: "rohit.d@yahoo.com",
      product: "Complete Stock Market & Price Action",
      type: "COURSE",
      amount: "₹2,499",
      date: "04 Oct 2026, 11:40 AM",
      status: "PAID",
    },
    {
      id: "ord-881",
      customer: "Sneha Nair",
      email: "sneha.n@gmail.com",
      product: "The Ultimate Guide to Options Greeks",
      type: "EBOOK",
      amount: "₹699",
      date: "03 Oct 2026, 06:10 PM",
      status: "PAID",
    },
    {
      id: "ord-880",
      customer: "Kunal Mehra",
      email: "kunal.m@outlook.com",
      product: "Bank Nifty & Nifty Options Playbook",
      type: "COURSE",
      amount: "₹2,999",
      date: "03 Oct 2026, 01:25 PM",
      status: "PAID",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Platform Analytics & Operations
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Real-time monitoring of transactions, educational catalog, and referral payouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/withdrawals"
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span>Process Withdrawals (2)</span>
          </Link>
        </div>
      </div>

      {/* 4 Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {s.label}
                </span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${s.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900">{s.value}</div>
                <div className="text-xs text-slate-500 mt-1 font-medium">{s.change}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Operations Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Link
          href="/admin/ebooks"
          className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-emerald-500 hover:shadow-md transition-all flex items-center gap-4 group"
        >
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm group-hover:text-emerald-600 transition-colors">
              Manage eBooks Catalog
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">Upload PDFs, edit pricing & chapters</p>
          </div>
        </Link>

        <Link
          href="/admin/courses"
          className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-indigo-500 hover:shadow-md transition-all flex items-center gap-4 group"
        >
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm group-hover:text-indigo-600 transition-colors">
              Manage Video Courses
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">Organize modules, lesson videos & notes</p>
          </div>
        </Link>

        <Link
          href="/admin/coupons"
          className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-500 hover:shadow-md transition-all flex items-center gap-4 group"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Tag className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm group-hover:text-amber-600 transition-colors">
              Discount Coupons
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">Generate promo codes & flash deals</p>
          </div>
        </Link>
      </div>

      {/* Recent Orders Feed */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="font-bold text-slate-900 text-lg">Recent Orders</h3>
            <p className="text-xs text-slate-500">Latest completed digital product purchases</p>
          </div>
          <Link href="/admin/orders" className="text-xs font-bold text-slate-700 hover:underline">
            View All Orders
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3">Order ID</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Product</th>
                <th className="pb-3">Amount</th>
                <th className="pb-3">Timestamp</th>
                <th className="pb-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/50">
                  <td className="py-3.5 font-mono text-slate-500 font-bold">{ord.id}</td>
                  <td className="py-3.5">
                    <div className="font-bold text-slate-900">{ord.customer}</div>
                    <div className="text-[11px] text-slate-400">{ord.email}</div>
                  </td>
                  <td className="py-3.5">
                    <div className="font-medium text-slate-800">{ord.product}</div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">{ord.type}</span>
                  </td>
                  <td className="py-3.5 font-black text-slate-900">{ord.amount}</td>
                  <td className="py-3.5 text-slate-500">{ord.date}</td>
                  <td className="py-3.5 text-right">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-100">
                      {ord.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
