# TradeGin V2 — Final Production Release Candidate Runbook

**Deadline:** 10 December 2026, 6:00 PM IST  
**Production Target:** https://tradegin.netlify.app (`master` branch / Neon host `ep-wispy-mouse-aoy7hklb`)  
**Current Verified Staging URL:** https://staging--tradegin.netlify.app (`staging` branch / Neon host `ep-wandering-wildflower-az92prx9`)

---

## 1. Release Candidate Identification & Diff Summary

- **Verified Code Release Commit (Staging):** `14eb7965bcb98ae2335bd19b31db78abf9329e3d` (`staging` merge of `fix/production-finalization-hardening` `8af07f2`)
- **Current Production (`master`) Commit:** `b6c75f893c43ae9295c1162702c1d872d224f41f` (`b6c75f8`)
- **Production Netlify Deploy (Active Baseline):** `6ae740d456127a90fa53a29b`
- **Schema / Migration Diff (`master..staging -- prisma/`):** Empty (`0` schema differences; both staging and production already report `6 migrations found — Database schema is up to date!`)
- **Secret Scan (`git diff master..staging`):** `0` leaked keys, secrets, or database credentials found.

---

## 2. Verification Summary Across Engineering & QA

- **Security Advisories (`npm audit --omit=dev` & full audit):** `0` vulnerabilities (`next` upgraded to `16.5.1`, `eslint-config-next` to `16.5.1`, `zod` & `follow-redirects` resolved via `npm audit fix`).
- **Build & Static Checks:**
  - `tsc --noEmit`: Passed (`0` errors)
  - Isolated `next build --webpack`: Passed (`61/61` static routes)
  - Targeted ESLint on all modified/new auth, middleware, referral & test files: Passed (`0` errors, `0` warnings; pre-existing repo lint debt documented separately without compiler/runtime blockers)
- **Automated Suites (Isolated Production Build `next start` + Disposable Neon `ep-old-waterfall-azz1r93i`):**
  - `scripts/test-login-middleware-regression.ts`: `21/21` passed
  - `scripts/test-e2e-marketplace-admin.ts`: `33/33` passed
  - `scripts/run-integration-tests.ps1`: `35/35` passed (`7` Priority 1 + `16` Phase 1 + `12` Phase 2 Hardening)
  - Logout, coupon validation, contact validation & all 19 Admin/Dashboard SSR UI routes: `23/23` passed
  - Security & unit suites: `test-admin-access.ts` (`15/15`), `test-withdrawals-security.ts` (`26/26`), `test-razorpay-fulfillment.ts` (`77/77`), `test-fulfillment-resilience-regression.ts` (`9/9`), `test-production-hardening-regression.ts` (`23/23`), `test-password-reset.ts` (`18/18`), `test-demo-reset-dryrun.ts` (`8/8`)
- **Live Staging Verification (`https://staging--tradegin.netlify.app`):**
  - `42/42` HTTP smoke tests passed (public routes, security headers, `[TEST] Price Action Starter Kit (₹10)` live without content leak, missing-product `404`s, unauthenticated `/admin` & `/dashboard` `307 -> /login`, private API `401 + no-store`, invalid webhook HMAC `400`).
  - Owner account `omkarshihare942@gmail.com` (`cmxg46nn00001l309n99o3bmy`) promoted cleanly to `ADMIN` on Staging only with `withdrawals_enabled = "false"`.

---

## 3. Payment Go / No-Go Checklist

| Gate | Status | Notes |
| --- | --- | --- |
| Server-side product price & coupon lookup | GO | Verified in `create-order` (`33/33` E2E + `35/35` DB integration) |
| HMAC-SHA256 `/api/checkout/razorpay/verify` | GO | Constant-time compare, rejects tampered signatures (`400`) & `simulated: true` (`403`) |
| Webhook signature + `WebhookEvent` lease idempotency | GO | Rejects invalid HMAC (`400`); concurrent/duplicate deliveries grant strictly 1 purchase & 1 commission |
| Production LIVE Razorpay env vars in Netlify | GO (Metadata Present) | `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` present in `production` context |
| Hosted Razorpay TEST Checkout interactive UAT (`pay_...`) | **PENDING OWNER** | Must complete once on https://staging--tradegin.netlify.app/ebooks/test-price-action-10 |
| Withdrawals safe-off toggle (`withdrawals_enabled`) | **GO (KEEP FALSE)** | Remain `false` in production until manual payout SOP & tax/KYC compliance are approved |

---

## 4. Production Database Backup, Deployment & Rollback Plan

### A. Pre-Release Production Backup (Required Before `master` Merge)
```powershell
tsx scripts/backup-database-snapshot.ts --env=.env.production.local
```
- Verify snapshot JSON row counts (`2` existing `USER` records preserved, `0` financial rows) and SHA-256 checksum; confirm artifact remains gitignored under `backups/`.

### B. Zero-Migration Production Deployment (Only After Explicit Owner Authorization)
1. Confirm `prisma migrate status` against `.env.production.local` shows `6 migrations found — Database schema is up to date!` (already verified; zero destructive schema operations required).
2. Merge tested staging commit to `master` without rewriting history:
```powershell
git checkout master
git pull origin master
git merge --no-ff staging -m "Release TradeGin V2 production candidate"
git push origin master
```
3. Wait for Netlify production deploy on `master` to reach `state: ready`.

### C. Instant Rollback Procedure
- Because `master..staging` introduces **zero** Prisma schema changes (`prisma/` diff empty), rollback is instantaneous and database-safe:
  1. **Netlify UI / CLI Instant Rollback:** Re-publish prior production deploy `6ae740d456127a90fa53a29b` (`b6c75f8`).
  2. **Git Revert (if needed on `master`):** `git revert -m 1 <merge-commit-sha> && git push origin master`.
  3. **Financial Safety:** Never run `prisma migrate reset` or delete `Purchase`, `Referral`, `EarningsLedger`, `RefundRecord`, `WebhookEvent`, or `AuditLog` records during rollback.

---

## 5. Production ADMIN Onboarding & Catalog Publication Plan

1. **Review Existing Production Accounts (`ep-wispy-mouse-aoy7hklb`):**
   - Production currently contains `2` pre-existing `USER` accounts (`0` admins, `0` financial rows). Decide whether to keep or archive/remove them separately before go-live (never auto-deleted without explicit owner instruction).
2. **Owner Production Registration & ADMIN Promotion:**
   - Owner manually registers `omkarshihare942@gmail.com` at https://tradegin.netlify.app/signup.
   - Owner verifies login and authorizes one-time promotion:
```powershell
$env:ADMIN_EMAIL="omkarshihare942@gmail.com"
tsx scripts/bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute
```
   - Owner signs out and signs back in at https://tradegin.netlify.app/login to open `/admin`.
   - Verify `withdrawals_enabled` remains `"false"`.
3. **Real Commercial Catalog Publication (`/admin`):**
   - Follow [OWNER_CATALOG_AND_LAUNCH_CHECKLIST.md](./OWNER_CATALOG_AND_LAUNCH_CHECKLIST.md) to create and publish real Categories, eBooks (chapters for protected Web Reader), Courses (lessons + protected video URLs), optional Strategies/Articles/Coupons, and update `support_email` and `support_phone` under `/admin/settings`.
   - **Never** publish `[TEST]` products or `Test Staging Category` to Production.
4. **Post-Deploy Production Smoke Tests (Read-Only / Non-Destructive):**
   - Verify `GET /`, `/ebooks`, `/courses`, `/categories`, `/login`, `/signup`, `/privacy`, `/terms`, `/refund-policy` -> HTTP `200` with security headers.
   - Verify unauthenticated `GET /admin` & `/dashboard` -> `307 -> /login`; private APIs -> `401 + Cache-Control: no-store`.
   - Verify `POST /api/webhooks/razorpay` with invalid signature -> `400`.
   - Verify `POST /api/withdrawals` -> `403` disabled.
   - Verify owner's `ADMIN` session accesses `/admin`, and published catalog items appear on `/ebooks` / `/courses` without leaking chapter text or lesson video URLs.

---

## 6. Consolidated Owner Action & Approval Checklist

1. **On Staging Now (No Developer Wait Required):**
   - Sign out & sign back in at https://staging--tradegin.netlify.app/login with `omkarshihare942@gmail.com` to confirm your `/admin` console access.
   - Complete one ₹10 Razorpay **TEST** checkout at https://staging--tradegin.netlify.app/ebooks/test-price-action-10 and confirm library access + `PAID` order status; report the outcome (or any failure) and remove/unpublish the `[TEST]` item afterward.
2. **External Configuration Decision:**
   - Supply `RESEND_API_KEY` + verified sender domain in Netlify if self-service password-reset emails must work at launch (otherwise `/api/auth/forgot-password` safely fails closed `503`).
   - Confirm commercial `support_email` and `support_phone` values for `/admin/settings` and contact page.
3. **Explicit Authorizations Needed for Production Launch:**
   - Approve running production DB snapshot backup (`ep-wispy-mouse-aoy7hklb`).
   - Decide disposition of the `2` existing non-financial `USER` accounts on production.
   - Authorize merging `staging` into `master` and deploying https://tradegin.netlify.app.
   - After registering `omkarshihare942@gmail.com` on production, authorize promoting it to `ADMIN` via `bootstrap-admin.ts`.
