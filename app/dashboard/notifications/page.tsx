"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Bell,
  CheckCircle2,
  Wallet,
  ShoppingBag,
  Sparkles,
  CheckCheck,
  Megaphone,
  AlertCircle,
} from "lucide-react";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  isGlobal: boolean;
  createdAt: string;
}

function typeIcon(type: string) {
  switch (type) {
    case "REFERRAL": return <Sparkles className="w-4 h-4 text-emerald-600" />;
    case "PURCHASE": return <ShoppingBag className="w-4 h-4 text-blue-600" />;
    case "WITHDRAWAL": return <Wallet className="w-4 h-4 text-indigo-600" />;
    case "ANNOUNCEMENT": return <Megaphone className="w-4 h-4 text-amber-600" />;
    default: return <Bell className="w-4 h-4 text-slate-500" />;
  }
}

function typeColors(type: string) {
  switch (type) {
    case "REFERRAL": return "bg-emerald-50 border-emerald-200";
    case "PURCHASE": return "bg-blue-50 border-blue-200";
    case "WITHDRAWAL": return "bg-indigo-50 border-indigo-200";
    case "ANNOUNCEMENT": return "bg-amber-50 border-amber-200";
    default: return "bg-slate-50 border-slate-200";
  }
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/user/notifications");
      const data = await res.json();
      if (data.success) {
        setNotifications(data.notifications || []);
      }
    } catch (err) {
      console.error("Failed to load notifications:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await fetch("/api/user/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch {}
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await fetch("/api/user/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {}
    setMarkingAll(false);
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Notifications
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Activity updates for your purchases, referrals, and payouts.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            disabled={markingAll}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors disabled:opacity-70 shrink-0"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            {markingAll ? "Marking..." : "Mark All Read"}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {loading ? (
          [1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-slate-100 animate-pulse rounded-2xl" />
          ))
        ) : notifications.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-slate-200 rounded-3xl">
            <Bell className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-500">No notifications yet</p>
            <p className="text-xs text-slate-400 mt-1">Purchase, referral, and withdrawal updates will appear here.</p>
          </div>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification.id}
              className={`flex items-start gap-4 p-4 rounded-2xl border transition-all ${
                !notification.isRead ? typeColors(notification.type) : "bg-white border-slate-100"
              }`}
            >
              <div className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                !notification.isRead ? "bg-white shadow-sm" : "bg-slate-100"
              }`}>
                {typeIcon(notification.type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className={`text-sm font-bold ${notification.isRead ? "text-slate-700" : "text-slate-900"}`}>
                    {notification.title}
                  </h3>
                  {!notification.isRead && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
                  )}
                </div>
                <p className={`text-xs mt-0.5 leading-relaxed ${notification.isRead ? "text-slate-500" : "text-slate-700"}`}>
                  {notification.message}
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <span className="text-[11px] text-slate-400">
                    {new Date(notification.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {notification.isGlobal && (
                    <span className="text-[10px] px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-bold">
                      Broadcast
                    </span>
                  )}
                  {!notification.isRead && (
                    <button
                      onClick={() => handleMarkRead(notification.id)}
                      className="text-[11px] text-emerald-600 hover:underline font-semibold flex items-center gap-0.5"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Mark read
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
