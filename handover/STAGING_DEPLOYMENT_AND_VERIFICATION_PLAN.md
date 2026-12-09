# TradeGin V2 — Staging-Only Deployment & Verification Plan

**Source Working Branch:** `fix/production-finalization-hardening`  
**Target Environment:** Staging (`staging` branch &rarr; `https://staging--tradegin.netlify.app`)  
**Production Status:** **UNTOUCHED.** Do not merge to `master`, modify production Netlify env vars, run production migrations, initiate live Razorpay payments, or provision production admins under this plan.

---

## 1. Exact Git Changes to Be Merged

### Current Git State (Observed)
- Active branch: `fix/production-finalization-hardening` (HEAD `19dc69f`, currently aligned with `staging` `19dc69f`; `0` committed commits ahead).
- All hardening, security, admin access, password reset, and manual withdrawal changes currently reside as uncommitted changes in the working tree on `fix/production-finalization-hardening`.

### Files to Stage & Commit on `fix/production-finalization-hardening` (Explicit Paths Only)

> **CRITICAL:** Do **NOT** run `git add -A` or `git add .`. Exclude untracked `backups/` (contains production pre-migration backups `prod-pre-migration-2026-11-01T05-19-59-996Z.*`), any `.env.*.local` files, and `handover/CLIENT_CREDENTIALS_AND_ACCESS_MATRIX.md` if it holds credentials.

- **Modified Tracked Files (`45` files):**
  - Core auth, middleware, config & layout: `middleware.ts`, `next.config.ts`, `app/layout.tsx`, `app/globals.css`, `app/sitemap.ts`, `app/(auth)/login/page.tsx`, `app/(auth)/forgot-password/page.tsx`
  - Public storefront & contact hardening: `app/(public)/page.tsx`, `app/(public)/categories/page.tsx`, `app/(public)/categories/[slug]/page.tsx`, `app/(public)/courses/[slug]/page.tsx`, `app/(public)/ebooks/[slug]/page.tsx`, `app/(public)/contact/page.tsx`, `app/api/courses/route.ts`, `app/api/ebooks/route.ts`, `app/api/market-pulse/route.ts`, `components/layout/MarketPulseTicker.tsx`
  - Customer library, referrals & withdrawals: `app/dashboard/courses/[id]/page.tsx`, `app/dashboard/withdrawals/page.tsx`, `app/api/user/courses/[id]/route.ts`, `app/api/user/library/route.ts`, `app/api/user/orders/route.ts`, `app/api/user/referrals/route.ts`, `app/api/withdrawals/route.ts`
  - Payment, ledger & services: `lib/payment-fulfillment.ts`, `lib/services.ts`, `lib/validations.ts`, `app/api/checkout/razorpay/create-order/route.ts`, `app/api/auth/register/route.ts`
  - Admin SSR, settings, CRUD & withdrawals: `app/admin/page.tsx`, `app/admin/settings/page.tsx`, `app/admin/withdrawals/page.tsx`, `app/api/admin/articles/route.ts`, `app/api/admin/articles/[id]/route.ts`, `app/api/admin/categories/route.ts`, `app/api/admin/coupons/route.ts`, `app/api/admin/courses/route.ts`, `app/api/admin/ebooks/route.ts`, `app/api/admin/referrals/route.ts`, `app/api/admin/settings/route.ts`, `app/api/admin/strategies/route.ts`, `app/api/admin/strategies/[id]/route.ts`, `app/api/admin/users/route.ts`, `app/api/admin/withdrawals/route.ts`
  - Tooling & integration harness: `scripts/bootstrap-admin.ts`, `scripts/integration/harness.ts`, `scripts/run-integration-tests.ps1`
- **New Untracked Application, Test & Handover Files to Include:**
  - `lib/email.ts`, `app/api/auth/forgot-password/`, `app/api/auth/reset-password/`, `app/(auth)/reset-password/`, `app/api/contact/`
  - `components/products/CourseDetailClient.tsx`, `components/products/EbookDetailClient.tsx`
  - `scripts/integration/phase2-hardening-regression.ts`, `scripts/test-admin-access.ts`, `scripts/test-withdrawals-security.ts`, `scripts/test-password-reset.ts`, `scripts/test-production-hardening-regression.ts`
  - `handover/ADMIN_ACCESS_AND_WITHDRAWAL_READINESS.md`, `handover/STAGING_DEPLOYMENT_AND_VERIFICATION_PLAN.md` (review other `scripts/*.ts` & `handover/*.md` files before adding; keep `backups/` and `handover/CLIENT_CREDENTIALS_AND_ACCESS_MATRIX.md` **untracked**).

### Merge Commands (Run Only After Explicit Owner Approval)
```powershell
git status --short
# Stage only verified paths listed above (never backups/ or credential files)
git commit -m "feat(security): harden admin access, withdrawals reconciliation, ledger consistency & Stage A/B fixes"
git checkout staging
git pull origin staging
git merge --no-ff fix/production-finalization-hardening
git push origin staging
```

---

## 2. Required Prisma Migrations

- **Diff Check:** `git diff staging -- prisma/` is empty — **zero** new schema changes or migration files were introduced. Existing migrations end at `20261101030000_harden_financial_relations_and_content_defaults`.
- **Pre-Deploy Staging DB Check (Requires Approval + Staging `DIRECT_URL`):**
  1. Confirm `.env.staging.local` points strictly to Staging Neon host (`ep-wandering-wildflower-az92prx9`, never production).
  2. Inspect pending status: `.\node_modules\.bin\prisma.cmd migrate status` (with `.env.staging.local` loaded in shell).
  3. If any of the 6 existing migrations are not yet applied on Staging DB, run `.\node_modules\.bin\prisma.cmd migrate deploy`. Never run `prisma migrate reset`.
  4. On Netlify deploy, `netlify.toml` runs `npx prisma generate && npm run build` automatically.

---

## 3. Environment Configuration Checks

Verify Staging Netlify deploy context (`staging` branch) environment variables **without printing values** (`.env.staging.local` locally only defines `DATABASE_URL` and `DIRECT_URL`):

| Variable | Staging Scope / Requirement |
|---|---|
| `DATABASE_URL` | Staging Neon pooled connection (`ep-wandering-wildflower-az92prx9-pooler`, `sslmode=require`) |
| `DIRECT_URL` | Staging Neon direct connection (`ep-wandering-wildflower-az92prx9`, `sslmode=require`) |
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | Unique random >= 32-char staging secret (isolated from production) |
| `NEXTAUTH_URL` | `https://staging--tradegin.netlify.app` |
| `AUTH_TRUST_HOST` | `true` (ensures NextAuth respects Netlify proxy host header) |
| `RAZORPAY_KEY_ID` & `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay **TEST** key (`rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | Razorpay **TEST** secret |
| `RAZORPAY_WEBHOOK_SECRET` | Staging webhook secret (configured against `https://staging--tradegin.netlify.app/api/webhooks/razorpay`) |
| `RESEND_API_KEY` & `EMAIL_FROM` | Required only if validating live password-reset email delivery on staging; otherwise `/api/auth/forgot-password` fails closed (`503`) |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Optional for Phase 1; if unset, rate limiter runs in-memory fallback |

Confirm `netlify.toml` build configuration remains intact: `NODE_VERSION = "20"`, `NEXT_USE_NETLIFY_EDGE = "false"`, `@netlify/plugin-nextjs`, and security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).

---

## 4. Staging ADMIN Provisioning Procedure

Run against `--env=.env.staging.local` only after approval:

1. **Dry Run (Mandatory Audit):**
   - New Admin:
     ```powershell
     $env:ADMIN_EMAIL="<staging-admin-email>"
     $env:ADMIN_NAME="TradeGin Staging Admin"
     .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=.env.staging.local
     ```
   - Or Promote Existing Registered Staging Account:
     ```powershell
     $env:ADMIN_EMAIL="<existing-staging-email>"
     .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=.env.staging.local --promote-existing --confirm-email=<existing-staging-email>
     ```
2. **Verify Target Endpoint** in dry-run stdout matches staging endpoint (`ep-wandering-wildflower-az92prx9`) and check `PlatformSetting` audit shows `withdrawals_enabled = false`.
3. **Execute with `--execute`** (entering strong unique password interactively if provisioning a new user).
4. Optional for testing dual-admin maker-checker reconciliation on Staging: provision a **second** staging `ADMIN` account so `DUAL_AUTHORIZATION_REQUIRED` can also be verified in browser QA.

---

## 5. Authenticated Browser Testing Checklist (Staging)

Target: `https://staging--tradegin.netlify.app`

1. **Admin Auth & Role Routing:**
   - Sign in at `/login` with an `ADMIN` account whose email does **not** contain `"admin"` &rarr; confirm redirect lands on `/admin`, SSR stats load without errors, and reload (`F5`) preserves `/admin`.
   - Open `/login` while already signed in as `ADMIN` &rarr; confirm middleware redirects to `/admin`.
   - Test essential Admin workflows: eBooks list/create/edit, Courses list/create/lessons, Categories, Coupons, Orders, Referrals (including "Reconcile Missing Commissions"), Settings.
2. **Non-Admin & Unauthenticated Isolation:**
   - Sign in as a regular `USER` account &rarr; confirm redirect lands on `/dashboard`; manually navigate to `/admin` &rarr; redirected to `/dashboard`.
   - Fetch `/api/admin/withdrawals` and `/api/admin/settings` from the `USER` browser session &rarr; confirm HTTP `403`.
   - Log out / use incognito &rarr; confirm `/admin`, `/dashboard`, `/api/withdrawals`, and `/api/admin/withdrawals` return `/login` redirect or HTTP `401`.
3. **Default Fail-Closed Withdrawal State:**
   - Before toggling settings, visit `/dashboard/withdrawals` as `USER` &rarr; verify "Withdrawals coming soon. Stay tuned!" banner and disabled form controls; verify `POST /api/withdrawals` returns `403 WITHDRAWALS_COMING_SOON`.

---

## 6. Manual Withdrawal End-to-End Tests (Staging Only)

1. **Enable Staging Withdrawals Temporarily:** In `/admin/settings` on staging, enable **Manual Affiliate Withdrawals Activation** (`withdrawalsEnabled = true`), click **Save All Settings**, verify `Platform settings updated` confirmation (no false-save on errors).
2. **Create Verified Referral Balance (Razorpay TEST Mode):**
   - Sign up referred customer using referrer's code; complete Razorpay **TEST** mode checkout on staging &rarr; verify buyer entitlement unlocked and referrer credited in `/dashboard/referrals`.
3. **Happy Path (`PENDING -> APPROVED -> COMPLETED`):**
   - Referrer opens `/dashboard/withdrawals`, submits valid UPI ID + amount &ge; minimum &rarr; verify request appears as `PENDING` with masked UPI, available balance drops atomically, and duplicate second submission is blocked (`409`).
   - Admin 1 signs in &rarr; opens `/admin/withdrawals` &rarr; confirms eligibility pills (`Net Bal`, `Credited`, `Refs`) &rarr; clicks **Approve** (`APPROVED`). Confirm Admin cannot mark `COMPLETED` with placeholder UTR (`test`). Enter unique test UTR (e.g., `STGUTR2026120901`) and click **Mark Paid** &rarr; status becomes `PAID (COMPLETED)`, AuditLog shows 3+ events, customer sees `PAID` + UTR.
4. **Pre-Approval Rejection (`PENDING -> REJECTED`):**
   - Submit new request &rarr; Admin rejects `PENDING` request with reason &rarr; verify status becomes `REJECTED`, funds restored once, and `Total Earned` in `/dashboard/referrals` is NOT inflated.
5. **Reconciliation Guard on Initiated/Uncertain Payout (`APPROVED -> PROCESSING -> REJECTED`):**
   - Submit request &rarr; Admin 1 clicks **Approve** (`APPROVED`) &rarr; clicks **Mark Initiated** (`PROCESSING`).
   - Verify UI exposes **no** quick `Reject` button on `APPROVED` or `PROCESSING` (and direct API `PATCH { action: "REJECT" }` returns `409 RECONCILIATION_REQUIRED`).
   - If 2 staging admins exist, verify Admin 1 receives `403 DUAL_AUTHORIZATION_REQUIRED` if attempting `RECONCILE_RELEASE` on a payout Admin 1 initiated; have Admin 2 complete **Reconcile & Release** with bank-statement checkbox + trace ref (`STMT-STG-U30`) + documented findings &ge; 12 chars &rarr; verify `DEBIT_REVERSAL` restores wallet once and `WITHDRAWAL_RECONCILED_RELEASE` appears in Audit trail.
6. **Reset Safe Default:** Unless client explicitly instructs keeping staging withdrawals active, toggle `withdrawals_enabled` back to **DISABLED** after staging QA.

---

## 7. Rollback & Financial Reconciliation Procedures

### Instant Kill Switch & Deployment Rollback
1. **Disable Withdrawals Immediately (Zero Redeploy):** Open `/admin/settings` &rarr; toggle **Manual Affiliate Withdrawals Activation** to **DISABLED** (`withdrawals_enabled = "false"`). `POST /api/withdrawals` immediately returns `403`.
2. **Application Code Rollback:** Because zero Prisma schema migrations were changed, reverting the merge commit on `staging` (`git revert -m 1 <merge_commit_sha>` + `git push origin staging`) cleanly rolls back Netlify without schema downgrade issues. Ensure `withdrawals_enabled` stays `"false"` before reverting to older code lacking the two-step state machine.

### Financial Reconciliation Verification
Run `verifyUserLedgerConsistency(userId)` (from `lib/services.ts`) or equivalent SQL verification across active users:
- **Reservation Invariant:** Every `PENDING`, `APPROVED`, or `PROCESSING` `Withdrawal` must have `1` `LedgerType.DEBIT` (`referenceId = withdrawal.id`, `-amount`) and `0` `DEBIT_REVERSAL`/`CREDIT` entries.
- **Reconciliation/Rejection Invariant:** Every `REJECTED` `Withdrawal` must have `1` `DEBIT` and `1` `DEBIT_REVERSAL` (or legacy `CREDIT`) summing to net `0` withdrawal outflow.
- **Settlement Invariant:** Every `COMPLETED` `Withdrawal` must have `0` reversals, a valid non-placeholder UTR in `adminNotes` unique among `COMPLETED` withdrawals, and a matching `WITHDRAWAL_MARKED_PAID` row in `AuditLog`.
- **Balance Equation:** `SUM(EarningsLedger.amount) === (CREDITS - |CREDIT_REVERSALS| - NON_WITHDRAWAL_DEBITS) - (ACTIVE_WITHDRAWALS + COMPLETED_WITHDRAWALS)`.
