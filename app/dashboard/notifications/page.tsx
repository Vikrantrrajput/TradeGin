"use client";

import { useState } from "react";
import {
  Bell,
  CheckCircle2,
  Wallet,
  ShoppingBag,
  Sparkles,
  CheckCheck,
} from "lucide-react";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([
    {
      id: "nt-1",
      title: "Referral Commission Credited!",
      message: "You received ₹100 because Rahul S. purchased their first eBook.",
      type: "REFERRAL",
      date: "02 Oct 2026, 04:30 PM",
      isRead: false,
    },
    {
      id: "nt-2",
      title: "eBook Access Unlocked",
      message: "Mastering Price Action Trading in Indian Markets is now available in your library.",
      type: "PURCHASE",
      date: "28 Sep 2026, 11:15 AM",
      isRead: true,
    },
    {
      id: "nt-3",
      title: "Welcome to TradeGin!",
      message: "Thank you for joining India's dedicated trading education network.",
      type: "SYSTEM",
      date: "20 Sep 2026, 09:00 AM",
      isRead: true,
    },
  ]);

  const markAllRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, isRead: true })));
  };

  const markSingleRead = (id: string) => {
    setNotifications(notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Notifications
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Stay updated on your product updates, referral earnings, and announcements.
          </p>
        </div>

        <button
          onClick={markAllRead}
          className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors flex items-center gap-1.5"
        >
          <CheckCheck className="w-4 h-4 text-emerald-600" />
          <span>Mark all as read</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {notifications.map((n) => (
          <div
            key={n.id}
            onClick={() => markSingleRead(n.id)}
            className={`p-5 sm:p-6 transition-colors flex items-start gap-4 cursor-pointer hover:bg-slate-50/70 ${
              !n.isRead ? "bg-emerald-50/20" : ""
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                n.type === "REFERRAL"
                  ? "bg-emerald-100 text-emerald-700"
                  : n.type === "PURCHASE"
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {n.type === "REFERRAL" ? (
                <Wallet className="w-5 h-5" />
              ) : n.type === "PURCHASE" ? (
                <ShoppingBag className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm ${!n.isRead ? "font-black text-slate-900" : "font-bold text-slate-800"}`}>
                  {n.title}
                </h3>
                <span className="text-[11px] text-slate-400 shrink-0">{n.date}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
            </div>

            {!n.isRead && (
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
