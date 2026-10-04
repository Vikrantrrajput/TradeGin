"use client";

import { useState } from "react";
import { ShoppingBag, Search, Filter, RotateCcw, CheckCircle2, AlertCircle } from "lucide-react";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([
    {
      id: "ord-883",
      customer: "Aditya Verma",
      email: "aditya.v@gmail.com",
      product: "Mastering Price Action Trading",
      type: "EBOOK",
      originalPrice: 499,
      discount: 0,
      finalPrice: 499,
      stripePaymentId: "ch_3Pz79K2eZvKYlo2C",
      date: "04 Oct 2026, 02:15 PM",
      status: "PAID",
    },
    {
      id: "ord-882",
      customer: "Rohit Deshmukh",
      email: "rohit.d@yahoo.com",
      product: "Complete Stock Market & Price Action",
      type: "COURSE",
      originalPrice: 2499,
      discount: 200,
      finalPrice: 2299,
      stripePaymentId: "ch_3Pz76L3fZvKYlo8X",
      date: "04 Oct 2026, 11:40 AM",
      status: "PAID",
    },
    {
      id: "ord-881",
      customer: "Sneha Nair",
      email: "sneha.n@gmail.com",
      product: "The Ultimate Guide to Options Greeks",
      type: "EBOOK",
      originalPrice: 699,
      discount: 100,
      finalPrice: 599,
      stripePaymentId: "ch_3Pz71A4mZvKYlo9K",
      date: "03 Oct 2026, 06:10 PM",
      status: "PAID",
    },
  ]);

  const handleRefund = (orderId: string) => {
    if (confirm(`Are you sure you want to refund order ${orderId}? This will reverse referral rewards and revoke library access.`)) {
      setOrders(orders.map((o) => (o.id === orderId ? { ...o, status: "REFUNDED" } : o)));
      alert(`Order ${orderId} refunded and ledger debit reversed.`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Orders & Transactions
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Review customer purchases, payment identifiers, and process digital refunds.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">Order ID & Date</th>
                <th className="py-4 px-6">Customer</th>
                <th className="py-4 px-6">Product</th>
                <th className="py-4 px-6">Amount Paid</th>
                <th className="py-4 px-6">Stripe Ref</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6">
                    <div className="font-mono font-bold text-slate-900">{ord.id}</div>
                    <div className="text-[11px] text-slate-400">{ord.date}</div>
                  </td>
                  <td className="py-4 px-6">
                    <div className="font-bold text-slate-900">{ord.customer}</div>
                    <div className="text-[11px] text-slate-400">{ord.email}</div>
                  </td>
                  <td className="py-4 px-6">
                    <div className="font-medium text-slate-900">{ord.product}</div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">{ord.type}</span>
                  </td>
                  <td className="py-4 px-6">
                    <div className="font-black text-slate-900">₹{ord.finalPrice}</div>
                    {ord.discount > 0 && (
                      <div className="text-[10px] text-emerald-600 font-medium">Coupon -₹{ord.discount}</div>
                    )}
                  </td>
                  <td className="py-4 px-6 font-mono text-slate-500 text-[11px]">
                    {ord.stripePaymentId}
                  </td>
                  <td className="py-4 px-6">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        ord.status === "PAID"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {ord.status}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    {ord.status === "PAID" && (
                      <button
                        onClick={() => handleRefund(ord.id)}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors flex items-center gap-1 ml-auto"
                      >
                        <RotateCcw className="w-3 h-3" /> Refund
                      </button>
                    )}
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
