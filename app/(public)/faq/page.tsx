import Link from "next/link";
import { HelpCircle, BookOpen, GraduationCap, Wallet, ShieldCheck, TrendingUp } from "lucide-react";
import { isCoursesModuleEnabled } from "@/lib/features";
import { getReferralSettings } from "@/lib/services";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Frequently Asked Questions — TradeGin",
  description: "Find answers to all questions regarding TradeGin trading eBooks, strategies, payment methods, library access, and referral payouts.",
};

export default async function FAQPage() {
  const coursesEnabled = isCoursesModuleEnabled();
  const { minWithdrawal, ebookAmount, commissionPercent } = await getReferralSettings();
  const formattedMin = `₹${minWithdrawal.toLocaleString("en-IN")}`;

  const faqCategories = [
    {
      title: "eBooks & Learning Content",
      icon: BookOpen,
      questions: [
        {
          q: "How do I access my eBooks after purchasing?",
          a: "All purchases are unlocked automatically in your TradeGin Library immediately following successful checkout. You can read them right away inside our protected interactive web reader on any browser.",
        },
        {
          q: "Are the eBook updates free?",
          a: "Yes! Whenever we revise an eBook to reflect shifting market regulations, new chart studies, or strategy enhancements, you receive the updated edition inside your library at zero additional charge.",
        },
        {
          q: "What experience level are the eBooks designed for?",
          a: "We have titles catering to every stage: from complete beginners learning market structure and candlestick mechanics to experienced traders mastering option setups and risk frameworks.",
        },
      ],
    },
    ...(coursesEnabled
      ? [
          {
            title: "Video Masterclasses & Courses",
            icon: GraduationCap,
            questions: [
              {
                q: "How long do I have access to course materials?",
                a: "Every course enrollment comes with lifetime access. There are no monthly subscriptions, hidden maintenance fees, or expiration dates.",
              },
              {
                q: "Can I watch lessons at my own pace?",
                a: "Yes. Our video platform saves your exact lesson progress. You can pause, rewatch complex sections, and resume from your computer, iPad, or mobile phone whenever convenient.",
              },
            ],
          },
        ]
      : [
          {
            title: "Trading Strategies & PDF Playbooks",
            icon: TrendingUp,
            questions: [
              {
                q: "How do I access purchased strategy PDFs?",
                a: "Immediately after checkout, paid trading strategies unlock in your TradeGin Library and open inside our protected PDF viewer with watermark security and multi-device browser access.",
              },
              {
                q: "Do strategies include entry, stop-loss, and risk rules?",
                a: "Yes. Every strategy playbook outlines instrument focus, timeframe, execution triggers, and structured risk management parameters.",
              },
            ],
          },
        ]),
    {
      title: "Referral Rewards & UPI Withdrawals",
      icon: Wallet,
      questions: [
        {
          q: "How much can I earn through the TradeGin Referral Program?",
          a: `You earn ${commissionPercent}% commission (or applicable category reward, e.g. from ₹${ebookAmount.toLocaleString("en-IN")}) whenever a referred user completes an eligible first purchase of an eBook${coursesEnabled ? ", Strategy, or Course" : " or paid Strategy"}. There is no cap on referrals.`,
        },
        {
          q: "What is the minimum withdrawal amount?",
          a: `The minimum payout threshold is ${formattedMin}. Once your accumulated referral wallet hits ${formattedMin} or more, you can submit a withdrawal request directly to your Indian UPI ID.`,
        },
        {
          q: "How long does UPI processing take?",
          a: "Our administrative team reviews and settles UPI withdrawals regularly, typically within 24 to 48 business hours.",
        },
      ],
    },
    {
      title: "Payments & Compliance",
      icon: ShieldCheck,
      questions: [
        {
          q: "What payment methods do you accept?",
          a: "We accept UPI, credit/debit cards, NetBanking, and wallets through Razorpay's certified 256-bit encrypted checkout gateway.",
        },
        {
          q: "Does TradeGin give stock market tips or call recommendations?",
          a: "Strictly NO. TradeGin is an education and digital publishing platform. We provide frameworks, mathematical risk models, and price action knowledge. We do not provide buy/sell recommendations or advisory calls.",
        },
      ],
    },
  ];
  return (
    <div className="bg-slate-50 min-h-screen py-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-4">
            <HelpCircle className="w-3.5 h-3.5" /> KNOWLEDGE BASE
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Frequently Asked Questions
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mt-3">
            Everything you need to know about our products, platform library, and referral earnings.
          </p>
        </div>

        <div className="space-y-12">
          {faqCategories.map((cat, idx) => {
            const Icon = cat.icon;
            return (
              <div key={idx} className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    {cat.title}
                  </h2>
                </div>

                <div className="space-y-6 divide-y divide-slate-100">
                  {cat.questions.map((q, qIdx) => (
                    <div key={qIdx} className={qIdx > 0 ? "pt-6" : ""}>
                      <h3 className="text-base font-bold text-slate-900 mb-2">
                        {q.q}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {q.a}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Still have questions */}
        <div className="mt-16 bg-gradient-to-r from-slate-900 to-slate-950 text-white rounded-3xl p-8 text-center">
          <h3 className="text-2xl font-bold mb-2">Still have questions?</h3>
          <p className="text-slate-400 text-sm max-w-md mx-auto mb-6">
            Can&apos;t find what you are looking for? Our friendly student support team is just an email or message away.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition-all"
          >
            Contact Support Desk
          </Link>
        </div>
      </div>
    </div>
  );
}
