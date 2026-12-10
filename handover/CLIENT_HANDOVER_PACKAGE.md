# TradeGin V2 — Client Handover & Operations Package

**Delivery Date:** 9–10 December 2026  
**Live Production Website:** https://tradegin.netlify.app  
**Deployed Production Commit (`master`):** `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d` (Netlify Deploy ID: `6b199d35dbfa5a30054d749a` — `ready`)  
**Client ADMIN Console:** https://tradegin.netlify.app/admin *(sign in first at https://tradegin.netlify.app/login)*  
**Staging UAT Environment:** https://staging--tradegin.netlify.app *(separate database `ep-wandering-wildflower-az92prx9`, Razorpay TEST credentials, `withdrawals_enabled="true"`)*

---

## 1. First-Time Production ADMIN Setup & Password Change

1. **Current Production Account State (`ep-wispy-mouse-aoy7hklb`):**
   - Contains `2` pre-existing non-financial `USER` accounts (`testuser@gmail.com`, `tasktrader11@gmail.com`), preserved untouched (`0` purchases, `0` withdrawals, `0` catalog items).
   - `omkarshihare942@gmail.com` does **not yet exist** in Production and **must not** be confused with `mkarshihare942@gmail.com`.
2. **Owner Registration & One-Time Promotion:**
   - Sign up using **exact email `omkarshihare942@gmail.com`** at https://tradegin.netlify.app/signup with your chosen strong password (`>= 12` chars recommended). Do **not** share or commit that password anywhere.
   - Notify your technical operator once signup completes so they can run the audited promotion CLI against Production:
     ```powershell
     $env:ADMIN_EMAIL="omkarshihare942@gmail.com"
     tsx scripts/bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute
     ```
   - Log out and sign back in at https://tradegin.netlify.app/login — you will land directly on `/admin`.
3. **Changing Your Password Anytime (Authenticated Self-Service):**
   - Open https://tradegin.netlify.app/dashboard/profile (reachable via the sidebar link **Student Dashboard** -> **Profile Settings**).
   - Enter your current password and new password; the server verifies your current bcrypt hash (`PATCH /api/user/profile`) before saving. *(Note: Public self-service forgot-password email recovery via Resend is deferred cleanly; see Section 5.)*

---

## 2. Managing Categories, eBooks & Courses (No Developer Needed)

### A. Categories (`/admin/categories`)
- Create categories first (e.g., `Price Action`, `Options Trading`, `Technical Analysis`).
- Set Name, Description, Type (`EBOOK`, `COURSE`, or general), Active toggle, and optional custom referral bonus (`₹`).

### B. eBooks & Interactive Web Reader (`/admin/ebooks`)
- Click **Add eBook** and fill in:
  - **Details tab:** Title, short description (`>= 10` chars), detailed description (`>= 20` chars), Price (`INR`), Category, cover image URL, "What You Will Learn" bullet points (one per line), Featured toggle.
  - **Chapters tab (Important):** Phase 1 delivers eBooks through the **protected Interactive Web Reader** (unrestricted raw PDF downloads are disabled for piracy protection). Add every chapter (`title`, ordered `1, 2, 3...`, and full `content`).
  - Toggle **Active / Published** on the eBooks table to publish or unpublish.
  - *Purchase Protection:* Deleting an eBook with existing customer orders automatically unpublishes (`active: false`) instead of deleting, preserving paid customer library access.

### C. Courses & Video Lessons (`/admin/courses`)
- Click **Add Course** and fill in:
  - **Details tab:** Title, short description, detailed description, Price (`INR`), Category, thumbnail URL, total duration (e.g. `8.5 hrs`), Featured toggle.
  - **Media / Lessons tabs:** Replace any sample default embed URL with your unlisted YouTube (`https://www.youtube-nocookie.com/embed/...`) or private Vimeo embed URLs. Add each lesson's `title`, `videoUrl`, `duration`, `Free Preview` toggle, and optional written notes (`content`).
  - Toggle **Active / Published** to publish or unpublish. Deleting a course with existing purchases also safely unpublishes instead of deleting.

### D. Coupons, Free Strategies & Articles
- **Coupons (`/admin/coupons`):** Create `PERCENTAGE` or `FIXED` codes, minimum order value, total usage limit, per-user limit (`1`), and start/expiry timestamps.
- **Strategies (`/admin/strategies`) & Articles (`/admin/articles`):** Publish free educational trade setups and blog posts directly in `/admin`.

---

## 3. Orders, Refunds & Razorpay Operations Checklist

- **Order Review & Purchases/Entitlements (`/admin/orders` & Customer `/dashboard/library`):**
  - Purchases start `PENDING` on `/api/checkout/razorpay/create-order` (prices and coupon discounts calculated authoritatively on the server) and unlock library/course content **only** after HMAC-SHA256 verification (`/api/checkout/razorpay/verify`) or signed webhook confirmation (`/api/webhooks/razorpay`) transitions status to `PAID`.
- **Investigating Duplicate Payment Concerns & Accessing Financial Audit Records:**
  - Every Razorpay `razorpayPaymentId` is uniquely indexed on `Purchase`, every webhook delivery is fenced inside `WebhookEvent` (`provider` + `eventId` lease), and every refund/dispute is deduplicated by `RefundRecord.razorpayRefundId`.
  - Check **Admin -> Orders** (`/admin/orders`) for gateway `orderId`/`paymentId`, **Admin -> Referrals** (`/admin/referrals`), the **Audit (`N`)** history drawer on every row in `/admin/withdrawals`, or inspect `AuditLog`, `WebhookEvent`, `RefundRecord`, and `EarningsLedger` directly in Neon (`ep-wispy-mouse-aoy7hklb`).
- **Issuing Refunds (Operational SOP):**
  - TradeGin does **not** trigger automated gateway refunds or bank payouts directly from the admin UI.
  - To refund an eligible customer order (per `/refund-policy`), issue the refund in your **Razorpay LIVE Dashboard**, ensuring Razorpay sends the `refund.processed` webhook to `https://tradegin.netlify.app/api/webhooks/razorpay`. TradeGin automatically updates the purchase refund state and reverses any credited referral commission cleanly on webhook delivery.
- **Razorpay LIVE Verification Status (`LIVE PAYMENTS NOT VERIFIED — COMMERCIAL LAUNCH BLOCKED`):**
  1. Netlify `production` variables `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (both matching `****************jQ5W`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are present (CLI-masked), and tampered webhook HMACs fail closed (`400`) on `https://tradegin.netlify.app/api/webhooks/razorpay`. Because Netlify CLI masks key prefixes, **confirm in Netlify & Razorpay Dashboards** that both keys belong to your KYC-verified **LIVE (`rzp_live_...`)** account.
  2. Confirm Razorpay **LIVE Webhook** points to `https://tradegin.netlify.app/api/webhooks/razorpay` with events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `payment.dispute.created`, `payment.dispute.lost`, `payment.dispute.won`, and `payment.dispute.closed` enabled and its signing secret matching `RAZORPAY_WEBHOOK_SECRET`.
  3. Complete one controlled low-value LIVE purchase (`₹10`–`₹100`) on an owner-published product and verify order reconciliation + library unlock before public promotion.

---

## 4. Referrals, Financial Controls & Manual Withdrawals SOP

### A. Commission Earning & Balance Calculation (`/admin/referrals` & `/admin/settings`)
- **How Commissions Are Earned:** Credits are created inside `EarningsLedger` (`type: CREDIT`) only after a referred buyer completes a verified `PAID` purchase (`10%` or configured product/category flat rate, never exceeding collected `finalPrice`). Self-referrals and duplicate per-buyer referral rewards are blocked by database constraints.
- **How Balances Are Calculated (Exact Double-Entry):**
  - `Available Balance` = Sum(`CREDIT` + `CREDIT_REVERSAL` + `DEBIT` + `DEBIT_REVERSAL`), computed in PostgreSQL with exact `Decimal` precision.
  - `Total Net Earned` = Sum(`CREDIT` + `CREDIT_REVERSAL`) (lifetime referral earnings after refund reversals).
  - `Pending / In-Review` = Sum of active `Withdrawal` amounts (`PENDING`, `APPROVED`, `PROCESSING`).
  - `Completed Paid Out` = Sum of `COMPLETED` withdrawals.
  - Note: Any buyer full refund or lost chargeback writes a negative `CREDIT_REVERSAL` entry. If that pushes a referrer's ledger negative (`Refund Deficit`), withdrawals stay locked (`₹0` withdrawable) until future commissions offset the deficit.

### B. Customer Request & Admin Manual Settlement Workflow (`/admin/withdrawals`)
1. **Production State (`withdrawals_enabled` Disabled Pending ADMIN Onboarding):** In Production (`ep-wispy-mouse-aoy7hklb`), `PlatformSetting` is intentionally empty so `withdrawals_enabled` fails closed (`false`) until your permanent `ADMIN` account (`omkarshihare942@gmail.com`) is registered, promoted, verified in `/admin`, and you explicitly toggle **Withdrawals Enabled = ON** in `/admin/settings`. (Staging has `withdrawals_enabled="true"` verified in UAT.) There are no automated or instant bank transfers.
2. **Customer Request:** Eligible customers enter an amount (`>= minWithdrawalAmount`, up to `₹1,00,000`, `<= Available Balance`) and UPI handle (`user@bank`). Submitting acquires an exclusive database row lock on the user, creates one `PENDING` request, and atomically writes a negative `DEBIT` ledger reservation (one active request per user; duplicate/concurrent requests are rejected).
3. **Admin Review (`/admin/withdrawals`):** Open the queue and verify:
   - The `Self-Locked` badge (admins **cannot** approve, reject, or pay their own withdrawal requests).
   - Customer `Net Bal`, `Credited`, `Reversed`, and any red **`Refund Deficit`** warning badge.
   - If `APPROVE` is clicked on a `PENDING` request whose user fell into a refund deficit while waiting, the backend automatically blocks approval (`409 REFUND_DEFICIT_DETECTED`)—click **Reject** with a reason to release the `PENDING` reservation (`DEBIT_REVERSAL`) and offset the deficit.
4. **Manual Bank/UPI Payout Completion (Strict Duplicate-Prevention Rule):**
   - Click **Approve** (`PENDING -> APPROVED`), or optionally **Mark Initiated** (`APPROVED -> PROCESSING`) while verifying a bank transfer.
   - Independently send the INR amount via your business bank/UPI app to the customer's unmasked UPI ID shown on the active row.
   - **CRITICAL:** **Mark Paid (`COMPLETED`) MUST ONLY be clicked AFTER independently confirming in your bank/UPI statement that the money was actually debited and settled.** Never guess or enter placeholder references (`test`, `pending`, `000000`).
   - Enter the exact unique bank **UTR / Transaction Reference** (6–64 chars). TradeGin enforces global UTR uniqueness across all withdrawals so the same UTR cannot accidentally settle two requests. Once `COMPLETED`, the request is terminal and raw UPI IDs are masked again.
5. **Failed Payouts, Chargebacks & Disputes (Single-ADMIN vs Dual-ADMIN Controls):**
   - **Single-ADMIN Operation:** Routine customer payouts (`PENDING -> APPROVED -> [PROCESSING] -> COMPLETED`) and rejecting suspicious/invalid `PENDING` requests require only **1 ADMIN** (`omkarshihare942@gmail.com`). There are no automated or instant bank transfers; manual verification applies to every payout.
   - **Failed Payout Before Confirmation:** Plain **Reject** is blocked on `APPROVED` and `PROCESSING` requests (`409 RECONCILIATION_REQUIRED`) so funds already sent via bank cannot be silently refunded to the TradeGin wallet. Place uncertain transfers into `PROCESSING` via **Mark Initiated** or **Flag Exception**, verify bank statement non-settlement first, and release only via **Reconcile & Release** with bank failure confirmation, statement reference, and **two distinct `ADMIN` operators** (`Self-Locked` requests also require a second ADMIN). While operating with 1 ADMIN, double-check eligibility before clicking **Approve**, and leave any failed post-approval transfer safely in `PROCESSING` until a second trusted co-owner/finance `ADMIN` verifies and executes **Reconcile & Release**.
   - **Razorpay Refunds & Disputes/Chargebacks:** `refund.processed` (full) and `payment.dispute.lost` webhooks automatically revoke course/eBook entitlement (`REFUNDED`), restore coupon quota, write a unique `RefundRecord`, and record a referral `CREDIT_REVERSAL` + `AuditLog`. Open disputes (`payment.dispute.created`) log `PAYMENT_DISPUTE_OPENED` for review without revoking legitimate buyers prematurely.
6. **Balance Reconciliation & Emergency Kill Switch:**
   - Use `/admin/referrals` (**Reconcile Pending Referrals**) if a webhook-recovered payment ever missed referral crediting, or verify double-entry invariants (`rawLedgerBalance == netReferralCredits - pendingReserved - settledCompleted`).
   - **Emergency Kill Switch:** If any financial or payment anomaly is suspected, immediately open **Admin -> Settings** (`/admin/settings`), turn **Withdrawals Enabled OFF**, and click **Save Settings** (`withdrawals_enabled = false`). All new `POST /api/withdrawals` calls immediately fail closed with HTTP `403`, preserving every existing ledger & audit record intact.

---

## 5. Deferred Password Recovery & Support / Legal Pages

- **Deferred Self-Service Password Recovery (`/forgot-password` & `/reset-password`):**
  - Public email password reset via Resend is explicitly **deferred** for this handover (no insecure bypass exists; code & `18/18` unit tests are in place). Authenticated users change passwords safely anytime in `/dashboard/profile`.
  - When ready to activate reset emails later, confirm your Resend API key & verified sending domain (`mail.tradegin.in`) in Netlify environment settings (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`) and run one live reset-link test.
- **Support Settings & Legal/Policy Review (`/contact`, `/privacy`, `/terms`, `/refund-policy`):**
  - Update `support_email` and `support_phone` in **Admin -> Settings** (`/admin/settings`). `/contact` persists inquiries to `AuditLog` (`PUBLIC_CONTACT_INQUIRY`).
  - Legal pages are live and preserved for site credibility and future Google AdSense review (their presence alone does not guarantee AdSense approval). Before commercial launch, review two hardcoded references in code/copy: `support@tradegin.in` on `/refund-policy` and `Hyderabad, Telangana` jurisdiction in `/terms`.

---

## 6. Backup, Rollback & Security Recommendations

- **Database Backups:**
  - Pre-release snapshot utility: `tsx scripts/backup-database-snapshot.ts --target=production --env=.env.production.local` (exports SHA-256 verified JSON snapshot to gitignored `backups/`).
  - Neon also retains branch/point-in-time recovery snapshots.
- **Rollback Procedure:**
  - Current release introduces **zero** Prisma schema changes (`6/6` matching migrations between `master` and `staging`). Re-publishing the previous Netlify production deploy (`6ae740d456127a90fa53a29b`) rolls back application code immediately without database risk. Never delete financial/audit records during rollback.
- **Known Phase 1 Limitations & Security Recommendations:**
  1. **No Self-Hosted File/Video Upload Storage:** Phase 1 uses Web Reader text chapters and external unlisted/private video URLs (cloud bucket PDF/Stream uploads deferred to Phase 2).
  2. **No Password MFA / TOTP:** NextAuth uses email + bcrypt password credentials without 2FA; keep ADMIN password unique (`>= 12` chars) and restrict Netlify/Neon/Razorpay owner access strictly to authorized owners.
  3. **Distributed Rate Limiting:** In-memory per-instance rate limiting (`failClosed: true`) is active for Phase 1; add Upstash Redis (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) in Phase 2 for cross-container synchronization.
  4. **Transitive Repo ESLint Debt:** Build & TypeScript pass cleanly (`tsc --noEmit` exit `0`, `npm audit` `0` vulnerabilities); untouched legacy files carry pre-existing ESLint style warnings/errors (`no-explicit-any`, `set-state-in-effect`) with no runtime impact.

---

## 7. Phase 8 — Final Acceptance Matrix

| Area | Status | Evidence & Notes |
| --- | --- | --- |
| **Production Website (`master` deploy)** | **VERIFIED** | Commit `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d` deployed via Netlify `6b199d35dbfa5a30054d749a` (`ready`); `31/31` live HTTPS smoke checks passed |
| **ADMIN Authentication** | **VERIFIED** *(Staging)* / **PENDING OWNER SIGNUP** *(Prod)* | Production `omkarshihare942@gmail.com` does not exist yet — client must sign up at `/signup` before CLI promotion; Edge split auth `21/21` passed |
| **Catalog CRUD (`/admin`)** | **VERIFIED** *(Isolated E2E + UI)* | `37/37` HTTP E2E + `23/23` Admin/Dashboard UI route checks passed; production starts cleanly with `0` catalog items |
| **Product Publishing** | **VERIFIED** *(Staging)* / **CLIENT TASK** *(Prod)* | Production `/api/ebooks` & `/api/courses` return `[]` (`200`, `0` test leaks); owner creates commercial catalog post-onboarding |
| **Customer Checkout** | **VERIFIED** *(Staging TEST)* | Server pricing, coupons, `100%` coupon checkout, and `[TEST]` hosted Razorpay flow (`order_UA0fWSxBlnS6C3` / `pay_UA0mmRbExBWbVl`) reconciled |
| **LIVE Razorpay Payment** | **BLOCKED (NOT VERIFIED)** | Netlify `production` keys & webhook secret present (CLI-masked `****************jQ5W`); `rzp_live_` prefix, webhook `payment.dispute.*` registration & 1 controlled LIVE transaction require owner verification |
| **Purchase Fulfillment & Chargebacks** | **VERIFIED** | Webhook `payment.captured`, `order.paid`, `refund.processed`, & `payment.dispute.lost` idempotently reconciled (`79/79` payment + `37/37` Neon DB integration) |
| **Referrals & Manual Withdrawals** | **VERIFIED** *(Staging Active / Prod Paused)* | `29/29` Withdrawal Security + `14/14` Concurrency/Deficit/Reconciliation checks passed; Staging `withdrawals_enabled="true"`; Production kept safe-off until ADMIN verification & owner toggle |
| **Protected Content** | **VERIFIED** | Web Reader `pdfUrl: null`, course lessons & progress gated (`403` unpurchased/outsider, `200` paid owner) |
| **Orders** | **VERIFIED** | Buyer `/dashboard/orders` isolated & Admin `/admin/orders` verified (`200`) |
| **Security & Backups** | **VERIFIED** | `0` npm vulnerabilities, `no-store` private APIs, CSP/XFO headers, archived JWT invalidation, `6/6` migration parity, fresh pre-deploy backup (`production-pre-reset-2026-12-09T18-20-17-791Z.json`) restore-verified (`2` prod users preserved) |
| **Password Recovery** | **DEFERRED** | Code & token lifecycle tested (`18/18` unit tests); self-service email reset deferred cleanly while authenticated `/dashboard/profile` password change works |
| **Support & Legal Pages** | **VERIFIED** *(Review Items)* | `/contact`, `/privacy`, `/terms`, `/refund-policy` live (`200`); owner to configure `support_email`/`support_phone` in `/admin/settings` and verify `/refund-policy` email & `/terms` jurisdiction |
| **Client Documentation** | **VERIFIED** | Complete handover package, withdrawal SOP, catalog checklist, and release/rollback runbook finalized in `handover/` |
