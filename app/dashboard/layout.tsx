"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  TrendingUp,
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  Wallet,
  ArrowDownToLine,
  Bell,
  User,
  LogOut,
  Shield,
  Menu,
  X,
  ExternalLink,
  ShoppingBag,
} from "lucide-react";
import { useSession, signOut } from "next-auth/react";

const navItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/library", label: "My Library", icon: BookOpen },
  { href: "/dashboard/orders", label: "My Orders", icon: ShoppingBag },
  { href: "/dashboard/referrals", label: "Referrals & Rewards", icon: Wallet },
  { href: "/dashboard/withdrawals", label: "UPI Withdrawals", icon: ArrowDownToLine },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/profile", label: "Profile Settings", icon: User },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number>(0);

  useEffect(() => {
    async function loadWalletBalance() {
      try {
        const res = await fetch("/api/user/referrals");

        if (!res.ok) {
          throw new Error("Failed to load wallet balance");
        }

        const data = await res.json();
        const balance = data?.stats?.availableBalance;

        if (typeof balance === "number" && Number.isFinite(balance)) {
          setWalletBalance(balance);
        }
      } catch (error) {
        console.error("Failed to load wallet balance:", error);
      }
    }

    loadWalletBalance();
  }, []);


  const isActive = (item: (typeof navItems)[0]) => {
    if (item.exact) return pathname === item.href;
    return pathname.startsWith(item.href);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans">
      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-slate-900 text-white sticky top-0 z-40">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-7 h-7 bg-emerald-600 rounded-lg flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-lg">Trade<span className="text-emerald-400">Gin</span></span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          aria-label="Toggle dashboard menu"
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

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-slate-950 text-slate-300 transform transition-transform duration-300 ease-in-out md:translate-x-0 md:static flex flex-col justify-between ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        <div className="flex-1 flex flex-col min-h-0">
          {/* Brand */}
          <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800/80 shrink-0">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 bg-emerald-600 rounded-xl flex items-center justify-center text-white group-hover:bg-emerald-500 transition-colors">
                <TrendingUp className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-xl text-white tracking-tight">
                Trade<span className="text-emerald-400">Gin</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900"
              aria-label="Close dashboard menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User info snippet */}
          <div className="p-4 mx-3 my-4 rounded-2xl bg-slate-900 border border-slate-800 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-600/30 text-emerald-400 flex items-center justify-center font-bold text-xs uppercase border border-emerald-500/30">
                {session?.user?.name ? session.user.name.charAt(0) : "U"}
              </div>
              <div className="overflow-hidden flex-1">
                <div className="font-bold text-white text-xs truncate">
                  {session?.user?.name || "Student Trader"}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Code: <span className="font-mono text-emerald-400 font-bold">{session?.user?.referralCode || "TGREF"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Nav links */}
          <nav className="px-3 space-y-1 flex-1 overflow-y-auto pb-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${active
                    ? "bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20"
                    : "text-slate-400 hover:text-white hover:bg-slate-900"
                    }`}
                >
                  <Icon className={`w-4 h-4 ${active ? "text-slate-950" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {/* Admin Link if role is ADMIN */}
            {session?.user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-amber-400 hover:text-amber-300 hover:bg-slate-900 transition-colors mt-4 border border-amber-500/20"
              >
                <Shield className="w-4 h-4 text-amber-400" />
                <span>Admin Console</span>
              </Link>
            )}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-2">
          <Link
            href="/"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
          >
            <span>Back to Public Site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/20 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Navbar */}
        <header className="hidden md:flex h-16 bg-white border-b border-slate-200/80 items-center justify-between px-8 sticky top-0 z-30">
          <div className="text-sm font-semibold text-slate-700">
            TradeGin Student Dashboard
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/withdrawals"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition-colors"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                Wallet: ₹{walletBalance.toLocaleString("en-IN")}
              </span>
            </Link>

            <Link
              href="/dashboard/notifications"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors relative"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500" />
            </Link>

            <Link
              href="/dashboard/profile"
              className="flex items-center gap-2 pl-2 border-l border-slate-200 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold">
                {session?.user?.name ? session.user.name.charAt(0) : "U"}
              </div>
              <span>{session?.user?.name || "Account"}</span>
            </Link>
          </div>
        </header>

        {/* Page Children */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
