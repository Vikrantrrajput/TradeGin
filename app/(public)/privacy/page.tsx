export const metadata = {
  title: "Privacy Policy — TradeGin",
  description: "TradeGin privacy policy outlining how we collect, protect, and process user data, payments, and account details.",
};

export default function PrivacyPage() {
  return (
    <div className="bg-slate-50 min-h-screen py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/80 shadow-sm space-y-8">
          <div>
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
              Data Protection
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
              Privacy Policy
            </h1>
            <p className="text-slate-500 text-xs mt-2">Last updated: October 2026</p>
          </div>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">1. Information We Collect</h2>
            <p>
              When you register on TradeGin or purchase our products, we collect the following types of information:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Account Information:</strong> Name, email address, password hash, and optional profile image.</li>
              <li><strong>Financial & Transaction Data:</strong> Payment transaction IDs, product purchases, and invoice records handled via Stripe. We do NOT store your credit card numbers on our servers.</li>
              <li><strong>Withdrawal Information:</strong> Indian UPI IDs submitted for referral payouts.</li>
              <li><strong>Platform Usage Data:</strong> Reading progress, lesson completions, IP address, and browser cookies.</li>
            </ul>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">2. How We Use Your Data</h2>
            <p>We process your data for the following legitimate purposes:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Granting instant access to purchased digital eBooks and courses in your library.</li>
              <li>Calculating and attributing genuine referral commissions and processing requested UPI payouts.</li>
              <li>Sending transactional notifications regarding order receipts, password resets, and account updates.</li>
              <li>Detecting fraudulent activities, unauthorized file distribution, and ensuring platform security.</li>
            </ul>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">3. Third-Party Service Providers</h2>
            <p>
              We partner with industry-leading, SOC-2 compliant vendors to operate our services securely:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Stripe:</strong> Payment processing and secure card tokenization.</li>
              <li><strong>Resend:</strong> Secure transactional email delivery.</li>
              <li><strong>Cloudflare R2 & Cloudinary:</strong> Encrypted digital file storage and optimized image delivery.</li>
            </ul>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">4. Data Security & Storage</h2>
            <p>
              TradeGin implements industry-standard 256-bit SSL encryption for data in transit and at rest. Passwords are cryptographically salted and hashed using bcrypt. Access to databases is restricted strictly to authorized engineering personnel.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">5. Your Rights & Contact</h2>
            <p>
              You have the right to request access to your personal data, rectify inaccuracies, or request account closure. For any privacy-related questions or data deletion requests, contact us at <strong>privacy@tradegin.in</strong>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
