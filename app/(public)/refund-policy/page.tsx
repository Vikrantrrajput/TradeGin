export const metadata = {
  title: "Refund & Cancellation Policy — TradeGin",
  description: "TradeGin policy on refunds, cancellations, and digital product access for trading eBooks and courses.",
};

export default function RefundPolicyPage() {
  return (
    <div className="bg-slate-50 min-h-screen py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/80 shadow-sm space-y-8">
          <div>
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
              Transparency
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
              Refund & Cancellation Policy
            </h1>
            <p className="text-slate-500 text-xs mt-2">Last updated: October 2026</p>
          </div>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">1. Nature of Digital Goods</h2>
            <p>
              TradeGin sells non-tangible, irrevocable digital educational goods (downloadable eBooks, online interactive readers, and video courses). Upon successful payment processing, access to the educational materials and digital assets is immediately unlocked and provisioned to your account library.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">2. Refund Eligibility Guidelines</h2>
            <p>
              Because digital assets cannot be &ldquo;returned&rdquo; once unlocked or downloaded, purchases are generally final. However, we maintain a customer-first policy under the following verified conditions:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Duplicate Purchases:</strong> If you accidentally purchased the same eBook or Course twice due to a payment gateway hiccup, the duplicate charge will be fully refunded within 5-7 business days.</li>
              <li><strong>Technical Provisioning Failure:</strong> If a technical error on our platform permanently prevents you from accessing your purchased content and our technical support team cannot resolve the issue within 48 hours of notification.</li>
            </ul>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">3. Non-Refundable Circumstances</h2>
            <p>Refunds will not be granted under the following conditions:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Trading performance, financial losses, or trading dissatisfaction in personal market execution.</li>
              <li>Change of mind after opening, reading, or watching substantial portions of the content.</li>
              <li>Accounts found in violation of our Terms of Service (e.g., credential sharing, content pirating, or referral abuse).</li>
            </ul>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">4. Effect on Referral Rewards</h2>
            <p>
              If a refund is processed for an order that generated a referral reward to an inviting user, that specific referral reward will be automatically debited/reversed from the referrer&apos;s ledger to maintain financial integrity.
            </p>
          </section>

          <section className="space-y-4 text-slate-600 text-sm leading-relaxed">
            <h2 className="text-lg font-bold text-slate-900">5. How to Submit a Refund Request</h2>
            <p>
              To request assistance regarding a billing discrepancy or technical error, email <strong>support@tradegin.in</strong> within 7 days of purchase. Please include your registered email address, order/transaction ID, and a brief description of the technical issue.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
