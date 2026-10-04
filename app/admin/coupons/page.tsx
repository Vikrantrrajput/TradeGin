"use client";

import { useState } from "react";
import { Tag, Plus, CheckCircle2, XCircle, Trash2 } from "lucide-react";

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState([
    {
      id: "cp-1",
      code: "TRADE100",
      discountType: "FIXED",
      discountValue: 100,
      usageCount: 48,
      usageLimit: 500,
      active: true,
      minOrderValue: 400,
    },
    {
      id: "cp-2",
      code: "TRADE200",
      discountType: "FIXED",
      discountValue: 200,
      usageCount: 22,
      usageLimit: 200,
      active: true,
      minOrderValue: 2000,
    },
    {
      id: "cp-3",
      code: "FESTIVE25",
      discountType: "PERCENTAGE",
      discountValue: 25,
      usageCount: 15,
      usageLimit: 100,
      active: false,
      minOrderValue: 500,
    },
  ]);

  const toggleActive = (id: string) => {
    setCoupons(coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Discount Coupons
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Create promotional codes, seasonal discounts, and minimum order requirements.
          </p>
        </div>

        <button
          onClick={() => alert("Open Create Coupon Modal")}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Coupon</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">Coupon Code</th>
                <th className="py-4 px-6">Discount</th>
                <th className="py-4 px-6">Min Order</th>
                <th className="py-4 px-6">Redemptions</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6 font-mono font-black text-slate-900 text-sm tracking-wider">
                    {c.code}
                  </td>
                  <td className="py-4 px-6 font-bold text-emerald-700">
                    {c.discountType === "PERCENTAGE" ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`}
                  </td>
                  <td className="py-4 px-6 text-slate-600">
                    ₹{c.minOrderValue}
                  </td>
                  <td className="py-4 px-6 text-slate-600">
                    {c.usageCount} / {c.usageLimit}
                  </td>
                  <td className="py-4 px-6">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        c.active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {c.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => toggleActive(c.id)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold transition-colors"
                    >
                      {c.active ? "Deactivate" : "Activate"}
                    </button>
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
