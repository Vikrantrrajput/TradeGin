import { getReferralSettings } from "@/lib/services";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Terms of Service — TradeGin",
  description: "Terms and conditions governing the use of TradeGin digital trading educational products and platform services.",
};

export default async function TermsPage() {
  const { minWithdrawal } = await getReferralSettings();
  const formattedMinWithdrawal = `₹${minWithdrawal.toLocaleString("en-IN")}`;
  return (
    <div className="bg-slate-50 min-h-screen py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/80 shadow-sm space-y-8">
          <div>
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
              Legal Agreement
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
              Terms of Service
            </h1>
            <p className="text-slate-500 text-xs mt-2">Last updated: October 2026</p>
          </div>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">1. Acceptance of Terms</h2>
            <p>
              By accessing or using TradeGin (&ldquo;the Platform&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;), you acknowledge that you have read, understood, and agreed to be bound by these Terms of Service. If you do not agree to these terms, you must not access or use our services.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">2. Educational Services & Regulatory Disclaimer</h2>
            <p>
              TradeGin provides digital educational content, including trading eBooks, video masterclasses, and analytical frameworks. TradeGin is NOT a financial intermediary, stockbroker, SEBI-registered investment advisor, or portfolio manager. Nothing on the Platform shall be construed as investment, tax, legal, or financial advice. All examples, hypothetical trades, and historical chart analyses are presented solely for training purposes.
            </p>
            <p>
              Trading in equities, futures, options, and foreign currencies involves significant risk of monetary loss. You are solely responsible for your trading and investment decisions.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">3. User Accounts & Security</h2>
            <p>
              When creating an account, you must provide accurate, complete, and current information. You are solely responsible for maintaining the confidentiality of your credentials and for all activities occurring under your account. Sharing your account or library credentials with third parties is strictly prohibited and constitutes grounds for immediate account suspension without refund.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">4. Intellectual Property & Digital Rights</h2>
            <p>
              All materials provided on TradeGin, including text, graphics, videos, code, logos, and eBooks, are the intellectual property of TradeGin and protected under copyright laws. You are granted a personal, non-exclusive, non-transferable license to view and read materials for personal educational use only. You may not reproduce, resell, redistribute, or reverse-engineer any content without express written authorization.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">5. Referral Program & Payout Terms</h2>
            <p>
              TradeGin operates a performance-based referral reward program. Rewards are credited only on genuine, first-time eligible purchases made by authentic referred individuals. Self-referrals, artificial account creation, spamming, and fraudulent schemes are prohibited. TradeGin reserves the right to audit, freeze, or reverse referral earnings found in violation of fair usage policies.
            </p>
            <p>
              Withdrawals to UPI are processed upon meeting the minimum threshold of {formattedMinWithdrawal}, subject to administrative identity and payout verification.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">6. Limitation of Liability</h2>
            <p>
              To the fullest extent permitted by applicable Indian law, TradeGin and its affiliates shall not be liable for any direct, indirect, punitive, or consequential damages resulting from your use or inability to use the platform, including financial trading losses incurred in capital markets.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">7. Governing Law</h2>
            <p>
              These Terms are governed by and construed in accordance with the laws of the Republic of India. Any disputes arising hereunder shall be subject to the exclusive jurisdiction of the competent courts in Hyderabad, Telangana.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
