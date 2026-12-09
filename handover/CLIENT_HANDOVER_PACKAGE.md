# TradeGin V2 — Client Handover & Operations Package

**Delivery Target:** 10 December 2026 — 6:00 PM IST  
**Production Website:** https://tradegin.netlify.app  
**Client ADMIN Console:** https://tradegin.netlify.app/admin *(sign in first at https://tradegin.netlify.app/login)*  
**Staging UAT Environment:** https://staging--tradegin.netlify.app *(separate database & Razorpay TEST credentials)*

---

## 1. First-Time Production ADMIN Setup & Password Change

1. Once production deployment is authorized and live on https://tradegin.netlify.app:
   - Sign up using your owner email (`omkarshihare942@gmail.com`) at https://tradegin.netlify.app/signup with your chosen strong password.
   - Do **not** share or commit that password anywhere.
   - Your technical operator will run the one-time promotion CLI against the production database:
     ```powershell
     $env:ADMIN_EMAIL="omkarshihare942@gmail.com"
     tsx scripts/bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute
     ```
   - Log out and sign back in at https://tradegin.netlify.app/login — you will land directly on `/admin`.
2. **Changing Your Password Anytime:**
   - Open https://tradegin.netlify.app/dashboard/profile (reachable via the sidebar link **Student Dashboard** -> **Profile Settings**).
   - Enter your current password and new password; the server verifies your current bcrypt hash before saving the new password.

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

- **Order Review (`/admin/orders`):** View every order (`PAID`, `PENDING`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`), discount coupon applied, and Razorpay `orderId` / `paymentId`.
- **Issuing Refunds (Operational SOP):**
  - TradeGin does **not** trigger automated gateway refunds or bank payouts directly from the admin UI.
  - To refund an eligible customer order (per `/refund-policy`), issue the refund in your **Razorpay LIVE Dashboard**, ensuring Razorpay sends the `refund.processed` webhook to `https://tradegin.netlify.app/api/webhooks/razorpay`. TradeGin automatically updates the purchase refund state and reverses any credited referral commission cleanly on webhook delivery.
- **Razorpay Pre-Flight Checklist Before Accepting Real Customer Payments:**
  1. Confirm Netlify `production` environment variables (`RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) hold **LIVE** (`rzp_live_...`) keys from your active KYC-verified Razorpay account (Netlify CLI masks secret values, so confirm directly in Netlify Dashboard + Razorpay LIVE Dashboard).
  2. Confirm Razorpay **LIVE Webhook** points to `https://tradegin.netlify.app/api/webhooks/razorpay` with events `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed` enabled and its signing secret matching `RAZORPAY_WEBHOOK_SECRET`.
  3. Complete one controlled low-value LIVE purchase (`₹10`–`₹100`) on an owner-published product and verify order reconciliation + library unlock before public promotion.

---

## 4. Referrals & Manual Withdrawals Management

- **Referrals (`/admin/referrals` & `/admin/settings`):**
  - Commissions credit automatically when a referred user completes a verified `PAID` purchase (`10%` or configured product/category rate, capped safely at collected price).
  - Self-referrals are blocked; refunded orders reverse the corresponding referral credit.
- **Manual UPI Withdrawals (`/admin/withdrawals`):**
  - **Default Safety State:** `withdrawals_enabled` is **`false`** at launch. Customers see a safe disabled notice until you explicitly choose to activate payouts.
  - **When Enabled Later:** Requests enter `PENDING` (funds atomically reserved) -> ADMIN reviews masked UPI & net ledger balance -> clicks **Approve** (`APPROVED`) -> sends manual UPI/IMPS bank transfer outside TradeGin -> enters genuine bank **UTR** via **Mark Paid** (`COMPLETED`).
  - **Exception Safety:** Once `APPROVED` or `PROCESSING`, plain `Reject` is blocked; releasing reserved funds from an initiated payout requires **Reconcile & Release** with bank failure verification and two distinct `ADMIN` operators.

---

## 5. Password Recovery & Support Configuration

- **Password Recovery (`/forgot-password` & `/reset-password`):**
  - Currently returns fail-closed HTTP `503` (`EMAIL_PROVIDER_NOT_CONFIGURED`) because transactional email is not configured yet.
  - **Required to Enable:** Create a Resend account, verify your sending domain (e.g., `mail.tradegin.in`), and add `RESEND_API_KEY` + `RESEND_FROM_EMAIL` in Netlify environment variables for both `production` and `branch:staging`, then redeploy and run an end-to-end reset email test.
- **Support Settings (`/admin/settings`):**
  - Update `support_email` (currently blank; `/refund-policy` references `support@tradegin.in`), `support_phone`, and `business_info`. Public contact form submissions (`/contact`) are persisted in `AuditLog` (`PUBLIC_CONTACT_INQUIRY`).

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
| **Production Website (`master` deploy)** | **PENDING OWNER ACTION** | Staging `fb728d66` ready & verified (`42/42` smoke); `master` merge/deploy awaits owner approval |
| **ADMIN Authentication** | **VERIFIED** *(Staging)* / **PENDING OWNER ACTION** *(Prod)* | Staging `omkarshihare942@gmail.com` logged in as `ADMIN`; Edge split auth `21/21`, password change verified (`PATCH /api/user/profile`) |
| **Catalog CRUD (`/admin`)** | **VERIFIED** *(Isolated E2E + UI)* | `33/33` HTTP E2E + `23/23` Admin/Dashboard UI route checks passed |
| **Product Publishing** | **VERIFIED** *(Staging)* | `[TEST] Price Action Starter Kit (₹10)` published & verified live; production holds `0` commercial items (client populates post-handover) |
| **Customer Checkout** | **VERIFIED** *(Staging TEST)* | Server pricing, coupons, `100%` coupon checkout, and `[TEST]` hosted Razorpay flow (`order_UA0fWSxBlnS6C3` / `pay_UA0mmRbExBWbVl`) reconciled |
| **LIVE Razorpay Payment** | **PENDING OWNER ACTION** | Netlify `production` keys & secrets present (masked by CLI); LIVE key prefix, webhook registration & 1 controlled LIVE transaction require owner verification |
| **Purchase Fulfillment** | **VERIFIED** | Webhook `payment.captured` + `order.paid` idempotently reconciled (`PAID`, `1` order, `0` duplicates) + `35/35` Neon DB integration |
| **Protected Content** | **VERIFIED** | Web Reader `pdfUrl: null`, course lessons & progress gated (`403` unpurchased/outsider, `200` paid owner) |
| **Orders** | **VERIFIED** | Buyer `/dashboard/orders` isolated & Admin `/admin/orders` verified (`200`) |
| **Security** | **VERIFIED** | `0` npm vulnerabilities (`next@16.5.1`), `no-store` private APIs, CSP/XFO headers, archived JWT invalidation, `6/6` migration parity, production backup restore verified |
| **Password Recovery** | **BLOCKED** *(Config)* | Code & token lifecycle tested (`18/18` unit tests); live `/api/auth/forgot-password` returns fail-closed `503` until `RESEND_API_KEY` + `RESEND_FROM_EMAIL` are supplied |
| **Support Configuration** | **PENDING OWNER ACTION** | `/contact` form persists to `AuditLog` (`200`); `support_email` & `support_phone` in `/admin/settings` and helpline display await owner values |
| **Client Documentation** | **VERIFIED** | Complete handover package, catalog checklist, and release/rollback runbook delivered in `handover/` |
