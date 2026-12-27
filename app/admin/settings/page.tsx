"use client";

import { useState, useEffect } from "react";
import {
  Settings,
  Save,
  CheckCircle2,
  ShieldAlert,
  Wallet,
  Loader2,
  Building2,
  Mail,
  Phone,
  FileCheck,
  ToggleLeft,
  ToggleRight,
  Percent,
  RefreshCw,
} from "lucide-react";

export default function AdminSettingsPage() {
  const [storeName, setStoreName] = useState("TradeGin");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [businessInfo, setBusinessInfo] = useState("TradeGin Digital Education Platform");

  const [referralProgramEnabled, setReferralProgramEnabled] = useState(true);
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(false);
  const [referralCommissionPercent, setReferralCommissionPercent] = useState(10);
  const [ebookReferralAmount, setEbookReferralAmount] = useState(100);
  const [strategyReferralAmount, setStrategyReferralAmount] = useState<string>("");
  const [minWithdrawalAmount, setMinWithdrawalAmount] = useState(200);

  const [policyPrivacyUrl, setPolicyPrivacyUrl] = useState("/privacy");
  const [policyTermsUrl, setPolicyTermsUrl] = useState("/terms");
  const [policyRefundUrl, setPolicyRefundUrl] = useState("/refund-policy");

  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/settings");
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setStoreName(data.settings.storeName || "TradeGin");
          setSupportEmail(data.settings.supportEmail || "");
          setSupportPhone(data.settings.supportPhone || "");
          setBusinessInfo(data.settings.businessInfo || "TradeGin Digital Education Platform");
          setReferralProgramEnabled(data.settings.referralProgramEnabled !== false);
          setWithdrawalsEnabled(data.settings.withdrawalsEnabled === true);
          setReferralCommissionPercent(
            data.settings.referralCommissionPercent !== undefined
              ? data.settings.referralCommissionPercent
              : 10
          );
          setEbookReferralAmount(
            data.settings.ebookReferralAmount !== undefined
              ? data.settings.ebookReferralAmount
              : 100
          );
          setStrategyReferralAmount(
            data.settings.strategyReferralAmount !== null &&
              data.settings.strategyReferralAmount !== undefined
              ? String(data.settings.strategyReferralAmount)
              : ""
          );
          setMinWithdrawalAmount(data.settings.minWithdrawalAmount || 200);
          setPolicyPrivacyUrl(data.settings.policyPrivacyUrl || "/privacy");
          setPolicyTermsUrl(data.settings.policyTermsUrl || "/terms");
          setPolicyRefundUrl(data.settings.policyRefundUrl || "/refund-policy");
        }
      }
    } catch (err) {
      console.warn("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaved(false);
    setSaveError("");

    try {
      const parsedStrategyFallback =
        strategyReferralAmount.trim() === "" ? null : Number(strategyReferralAmount);

      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          supportEmail,
          supportPhone,
          businessInfo,
          referralProgramEnabled,
          withdrawalsEnabled,
          referralCommissionPercent,
          ebookReferralAmount,
          strategyReferralAmount: parsedStrategyFallback,
          minWithdrawalAmount,
          policyPrivacyUrl,
          policyTermsUrl,
          policyRefundUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(data.error || "Failed to save settings.");
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setSaveError("Network error while saving settings. Please verify connection and try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 max-w-4xl font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-1">
            <Settings className="w-4 h-4 text-indigo-600" />
            <span>Store Configuration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Platform Settings
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Adjust store branding, referral rewards, minimum withdrawal limits, and legal policy links.
          </p>
        </div>

        <button
          onClick={loadSettings}
          className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-sm self-start sm:self-auto"
          title="Reload settings"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {saved && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Platform settings updated and persisted successfully!</span>
        </div>
      )}

      {saveError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Store Branding & Identity */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" /> Store Branding & Contact
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Marketplace Name
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Support Email (Optional)
              </label>
              <input
                type="email"
                placeholder="e.g. support@yourdomain.com (Leave blank until ready)"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Support Phone / WhatsApp (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. +91 98765 00000 (To be announced)"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Business Legal Entity
              </label>
              <input
                type="text"
                value={businessInfo}
                onChange={(e) => setBusinessInfo(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* 2. Referral & Commission System */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-600" /> Referral & Commission Programme
            </h2>

            <button
              type="button"
              onClick={() => setReferralProgramEnabled(!referralProgramEnabled)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                referralProgramEnabled
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              }`}
            >
              {referralProgramEnabled ? "Referrals Enabled" : "Referrals Disabled"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Default Commission Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={referralCommissionPercent}
                onChange={(e) => setReferralCommissionPercent(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Percentage of purchase price awarded to referrer if no category fixed override exists.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Minimum UPI Withdrawal Amount (₹)
              </label>
              <input
                type="number"
                min={50}
                value={minWithdrawalAmount}
                onChange={(e) => setMinWithdrawalAmount(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Minimum wallet balance required before a user can submit a withdrawal request.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                eBook Fixed Reward Fallback (₹)
              </label>
              <input
                type="number"
                min={0}
                value={ebookReferralAmount}
                onChange={(e) => setEbookReferralAmount(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Strategy Fixed Reward Fallback (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Not configured (uses commission % or category override)"
                value={strategyReferralAmount}
                onChange={(e) => setStrategyReferralAmount(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Used when Commission Rate is 0% and no category/product override exists. Leave blank to keep Strategy default behavior.
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Manual Affiliate Withdrawals Activation
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Keep OFF until payout operations, KYC/TDS procedures, and admin controls are approved. When enabled, verified users can submit manual UPI payout requests.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWithdrawalsEnabled(!withdrawalsEnabled)}
              className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                withdrawalsEnabled
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              {withdrawalsEnabled ? "Manual Withdrawals ENABLED" : "Withdrawals DISABLED (Safe Default)"}
            </button>
          </div>
        </div>

        {/* 3. Legal & Policy URLs */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-indigo-600" /> Store Policies & Legal Links
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Privacy Policy URL
              </label>
              <input
                type="text"
                value={policyPrivacyUrl}
                onChange={(e) => setPolicyPrivacyUrl(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Terms of Service URL
              </label>
              <input
                type="text"
                value={policyTermsUrl}
                onChange={(e) => setPolicyTermsUrl(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Refund Policy URL
              </label>
              <input
                type="text"
                value={policyRefundUrl}
                onChange={(e) => setPolicyRefundUrl(e.target.value)}
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Configurations...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save All Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
