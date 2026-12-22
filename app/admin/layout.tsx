"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  TrendingUp,
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  ShoppingBag,
  ArrowDownToLine,
  Tag,
  Users,
  Settings,
  ShieldAlert,
  ArrowLeft,
  Menu,
  X,
  LogOut,
  Share2,
  FolderTree,
  FileText,
  Inbox,
} from "lucide-react";
import { useSession, signOut } from "next-auth/react";
import { COURSES_ENABLED } from "@/lib/features";

const adminNavItems = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/inbox", label: "Inbox", icon: Inbox, showUnreadBadge: true },
  { href: "/admin/users", label: "Users & Profiles", icon: Users },
  { href: "/admin/ebooks", label: "eBooks Management", icon: BookOpen },
  ...(COURSES_ENABLED
    ? [{ href: "/admin/courses", label: "Courses Management", icon: GraduationCap }]
    : []),
  { href: "/admin/strategies", label: "Trading Strategies", icon: TrendingUp },
  { href: "/admin/articles", label: "Articles & Blog", icon: FileText },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/orders", label: "Orders & Transactions", icon: ShoppingBag },
  { href: "/admin/referrals", label: "Referral Engine", icon: Share2 },
  { href: "/admin/withdrawals", label: "UPI Withdrawals", icon: ArrowDownToLine },
  { href: "/admin/coupons", label: "Discount Coupons", icon: Tag },
  { href: "/admin/settings", label: "Platform Settings", icon: Settings },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadInboxCount, setUnreadInboxCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    const loadUnread = async () => {
      try {
        const res = await fetch("/api/admin/inbox?summaryOnly=1", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.success && typeof data?.counts?.unread === "number") {
          setUnreadInboxCount(data.counts.unread);
        }
      } catch {}
    };

    void loadUnread();
    const handleInboxEvent = () => {
      void loadUnread();
    };
    window.addEventListener("tradegin:inbox-updated", handleInboxEvent);
    return () => {
      active = false;
      window.removeEventListener("tradegin:inbox-updated", handleInboxEvent);
    };
  }, [pathname]);

  const isActive = (item: (typeof adminNavItems)[0]) => {
    if (item.exact) return pathname === item.href;
    return pathname.startsWith(item.href);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans text-slate-800">
      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-slate-950 text-white sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-400" />
          <span className="font-bold text-base">TradeGin <span className="text-amber-400">Admin</span></span>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          aria-label="Toggle admin menu"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </header>

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Admin Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-slate-950 text-slate-300 transform transition-transform duration-300 ease-in-out md:translate-x-0 md:static flex flex-col justify-between ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0">
          {/* Header */}
          <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800/80 shrink-0">
            <Link href="/admin" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-amber-500 rounded-xl flex items-center justify-center text-slate-950 font-black">
                A
              </div>
              <div>
                <span className="font-extrabold text-base text-white tracking-tight block">
                  Admin Console
                </span>
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                  TradeGin V2
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900"
              aria-label="Close admin menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? "bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                      : "text-slate-400 hover:text-white hover:bg-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-slate-950" : "text-slate-400"}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.showUnreadBadge && unreadInboxCount > 0 && (
                    <span
                      data-testid="admin-inbox-unread-badge"
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black leading-none shrink-0 ${
                        active ? "bg-slate-950 text-amber-400" : "bg-amber-500 text-slate-950"
                      }`}
                    >
                      {unreadInboxCount > 99 ? "99+" : unreadInboxCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Student Dashboard</span>
          </Link>
          <button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/20 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="hidden md:flex h-16 bg-white border-b border-slate-200 items-center justify-between px-8 sticky top-0 z-30">
          <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Production Engine • Admin Mode
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span>Admin: {session?.user?.email || "admin@tradegin.in"}</span>
            <Link
              href="/"
              target="_blank"
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors"
            >
              View Public Site
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}