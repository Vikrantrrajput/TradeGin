"use client";

import { useState } from "react";
import { BookOpen, Plus, Edit2, Trash2, CheckCircle2, XCircle, Search, Eye } from "lucide-react";
import Link from "next/link";

export default function AdminEbooksPage() {
  const [ebooks, setEbooks] = useState([
    {
      id: "eb-1",
      title: "Mastering Price Action Trading in Indian Markets",
      slug: "mastering-price-action-trading",
      price: 499,
      category: "Price Action",
      salesCount: 420,
      active: true,
      featured: true,
    },
    {
      id: "eb-2",
      title: "The Ultimate Guide to Options Greeks & Strategies",
      slug: "options-greeks-strategies",
      price: 699,
      category: "Options Trading",
      salesCount: 310,
      active: true,
      featured: true,
    },
    {
      id: "eb-3",
      title: "Risk Management & The Disciplined Trader's Mindset",
      slug: "risk-management-mindset",
      price: 399,
      category: "Psychology",
      salesCount: 185,
      active: true,
      featured: false,
    },
    {
      id: "eb-4",
      title: "Technical Indicators Decoded: RSI, MACD & EMA Systems",
      slug: "technical-indicators-decoded",
      price: 449,
      category: "Technical Analysis",
      salesCount: 140,
      active: true,
      featured: false,
    },
  ]);

  const toggleActive = (id: string) => {
    setEbooks(ebooks.map((eb) => (eb.id === id ? { ...eb, active: !eb.active } : eb)));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            eBooks Catalog Management
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Create, edit, price, and publish digital trading field guides.
          </p>
        </div>

        <button
          onClick={() => alert("Open New eBook Creation Modal")}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add New eBook</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50">
                <th className="py-4 px-6">eBook Title</th>
                <th className="py-4 px-6">Category</th>
                <th className="py-4 px-6">Price</th>
                <th className="py-4 px-6">Sales</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ebooks.map((eb) => (
                <tr key={eb.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6 font-bold text-slate-900 max-w-xs truncate">
                    {eb.title}
                  </td>
                  <td className="py-4 px-6">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {eb.category}
                    </span>
                  </td>
                  <td className="py-4 px-6 font-black text-slate-900">₹{eb.price}</td>
                  <td className="py-4 px-6 text-slate-600">{eb.salesCount} copies</td>
                  <td className="py-4 px-6">
                    <button
                      onClick={() => toggleActive(eb.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        eb.active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {eb.active ? "Published" : "Draft"}
                    </button>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/ebooks/${eb.slug}`}
                        target="_blank"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="View Public Page"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => alert(`Edit ${eb.title}`)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="Edit Details"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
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
