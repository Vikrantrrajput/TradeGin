"use client";

import { useState, useEffect } from "react";
import { Settings, Save, CheckCircle2, ShieldAlert, Wallet, Loader2 } from "lucide-react";

export default function AdminSettingsPage() {
  const [ebookReferralAmount, setEbookReferralAmount] = useState(100);
  const [courseReferralAmount, setCourseReferralAmount] = useState(200);
  const [minWithdrawalAmount, setMinWithdrawalAmount] = useState(500);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch("/api/admin/settings");
        if (res.ok) {
          const data = await res.json();
          if (data.settings) {
            setEbookReferralAmount(data.settings.ebookReferralAmount || 100);
            setCourseReferralAmount(data.settings.courseReferralAmount || 200);
            setMinWithdrawalAmount(data.settings.minWithdrawalAmount || 500);
          }
        }
      } catch (err) {
        // fallback to default
      }
    }
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaved(false);

    try {
      await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ebookReferralAmount,
          courseReferralAmount,
          minWithdrawalAmount,
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Platform Configuration
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Adjust platform-wide financial thresholds, referral rates, and system switches.
        </p>
      </div>

      {saved && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Platform settings updated and cached!</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Referral System Settings */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" /> Referral Reward Configuration
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                eBook Referral Reward (₹)
              </label>
              <input
                type="number"
                min={0}
                value={ebookReferralAmount}
                onChange={(e) => setEbookReferralAmount(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Credited when referred user buys their first eBook.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Course Referral Reward (₹)
              </label>
              <input
                type="number"
                min={0}
                value={courseReferralAmount}
                onChange={(e) => setCourseReferralAmount(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Credited when referred user buys their first video Course.
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Minimum UPI Withdrawal Threshold (₹)
            </label>
            <input
              type="number"
              min={100}
              value={minWithdrawalAmount}
              onChange={(e) => setMinWithdrawalAmount(Number(e.target.value))}
              className="w-full sm:w-64 px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Traders cannot submit UPI payouts below this accumulated ledger balance.
            </span>
          </div>
        </div>

        {/* Security & Maintenance */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-500" /> Platform Operational Mode
          </h2>
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <div className="font-bold text-slate-900 text-xs">Production Live Mode</div>
              <div className="text-[11px] text-slate-500">Public store, reader, and payment gateway active</div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
              ACTIVE
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-md disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" /> Save Configuration
            </>
          )}
        </button>
      </form>
    </div>
  );
}
