# TradeGin V2 — Admin Access & Manual Withdrawal Readiness Report

**Branch:** `fix/production-finalization-hardening`  
**Scope:** Priority Task 1 (Secure Admin Dashboard Access), Task 2–4 (Manual Admin-Approved Withdrawal Workflow & Security Suite), Task 5 (Staging & Production Activation Plan).  
**Production State:** Unchanged. Production database, production environment variables, `master` branch, live Razorpay config, and live payouts remain untouched.

---

## 1. Admin Access Implementation Status

**Status: HARDENED & VERIFIED LOCALLY (Awaiting Explicit Owner Approval for Staging/Production Account Provisioning)**

### Audit Findings & Remediations
1. **Login Role Redirect Defect Fixed (`app/(auth)/login/page.tsx`):**
   - **Defect Found:** Post-login redirect previously checked `email.toLowerCase().includes("admin")`, which routed legitimate `ADMIN` users whose email lacked `"admin"` to `/dashboard` instead of `/admin`.
   - **Fix Applied:** After `signIn("credentials")`, the login flow calls `getSession()`, inspects `session?.user?.role === "ADMIN"`, validates `callbackUrl` as a safe internal path (`startsWith("/") && !startsWith("//")`), and redirects `ADMIN` users directly to `/admin` (or `/dashboard` for `USER`).
   - **Middleware Consistency (`middleware.ts`):** Logged-in `ADMIN` users visiting `/login` or `/signup` are likewise redirected to `/admin` rather than `/dashboard`.
2. **Server-Side SSR Authorization Added (`app/admin/page.tsx`):**
   - **Defect Found:** `app/admin/page.tsx` queried aggregate revenue, user counts, referrals, pending withdrawals, and recent orders on the server without independently verifying `auth()` inside the component, relying solely on `middleware.ts`.
   - **Fix Applied:** Added `const session = await auth()` inside `AdminOverviewPage()` redirecting unauthenticated requests to `/login?callbackUrl=/admin` and non-`ADMIN` sessions to `/dashboard`. Confirmed all sibling pages under `app/admin/*` are `"use client"` views backed by protected `/api/admin/*` routes.
3. **One-Time Account Promotion Support Added (`scripts/bootstrap-admin.ts`):**
   - **Existing Guard:** `bootstrapSystem` preserves dry-run-by-default (`--execute` required to write), checks target database hostname cleanly, rejects predictable/short passwords, preserves existing accounts, and blocks accidental promotion of regular users.
   - **Enhancement:** Added an explicit, confirmation-gated `--promote-existing --confirm-email=<email>` workflow that preserves the user's existing `passwordHash`, purchase history, entitlements, and referral ledger while updating only `role` to `Role.ADMIN` inside a transaction and recording `ADMIN_PROMOTED_CLI` in `AuditLog`.

---

## 2. Exact Admin Provisioning Steps

> **IMPORTANT APPROVAL GATE:** Do **not** run provisioning or promotion against `production` without explicit project-owner confirmation of the exact target email address, target Neon database endpoint, and execution timing. Never commit passwords, `.env.*` files, or credentials to Git or chat logs.

### Option A — Create a New Dedicated Owner Admin Account
1. Confirm `ADMIN_EMAIL` is not already registered in the target environment (`staging` or `production`).
2. Prepare a terminal session with target environment `DATABASE_URL` and `DIRECT_URL` (or pass `--env=.env.<env>.local` pointing to an untracked local env file). Never pass plain-text passwords in bash history when avoidable; let `bootstrap-admin.ts` prompt interactively in TTY or load from a protected secret env var cleared immediately after execution.
3. **Step 1 — Mandatory Dry Run (Audit Only):**
   ```powershell
   $env:ADMIN_EMAIL="<owner-admin-email>"
   $env:ADMIN_NAME="TradeGin Owner"
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file>
   ```
   Verify output prints the expected Neon hostname, database name, `ADMIN_EMAIL`, and `Role: ADMIN` creation availability.
4. **Step 2 — Authorized Execution:**
   ```powershell
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file> --execute
   ```
   Enter a unique strong password (>= 12–16 chars recommended) at the masked interactive prompt.

### Option B — Promote an Existing Registered Owner Account (`USER` -> `ADMIN`)
1. Confirm the owner already registered cleanly via `/signup` and holds the exact verified email address.
2. **Step 1 — Mandatory Dry Run:**
   ```powershell
   $env:ADMIN_EMAIL="<existing-owner-email>"
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file> --promote-existing --confirm-email=<existing-owner-email>
   ```
   Verify output confirms existing `passwordHash` and counts of preserved purchases/ledger records without modifying anything.
3. **Step 2 — Authorized Execution:**
   ```powershell
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file> --promote-existing --confirm-email=<existing-owner-email> --execute
   ```
4. **Step 3 — Post-Provisioning Verification:**
   - Owner signs in at `/login` over HTTPS -> redirected automatically to `/admin`.
   - Owner receives a fresh session JWT containing `role: "ADMIN"`. (If the owner already had an older `USER` session open, log out and log back in so the JWT mints the new `ADMIN` claim.)
   - Verify a standard `USER` account receives HTTP `403` on `/api/admin/withdrawals` and redirect `/admin` -> `/dashboard`.

---

## 3. Withdrawal System Implementation Status

**Status: MANUAL WORKFLOW IMPLEMENTED & TESTED; KEPT SAFELY DISABLED BY DEFAULT (`withdrawals_enabled = "false"`) PENDING ACTIVATION APPROVAL**

### Audit Findings Remediated
1. **Replaced Unconditional Phase 1 Stub with Controlled Activation Flag (`withdrawals_enabled`):**
   - Controlled via `PlatformSetting` key `"withdrawals_enabled"` (defaults fail-closed to `"false"` in `DEFAULT_PLATFORM_SETTINGS`, `isWithdrawalsEnabled()`, `GET /api/admin/settings`, and `POST /api/withdrawals`).
   - While `"false"`, `POST /api/withdrawals` returns HTTP `403` (`WITHDRAWALS_COMING_SOON`) and `/dashboard/withdrawals` keeps submission controls disabled.
2. **Enforced Strict Two-Step Manual State Machine + Initiated Payout Reconciliation (`lib/services.ts` & `app/api/admin/withdrawals/route.ts`):**
   - Previously `PATCH /api/admin/withdrawals` jumped `PENDING -> COMPLETED`, accepted missing references (`UPI/${Date.now()}`), lacked `SELECT ... FOR UPDATE`, allowed self-approval, and refunded `REJECT` outside a transaction using `LedgerType.CREDIT` (which inflated `totalEarned`).
   - Implemented `processAdminWithdrawalAction` with explicit transitions inside `prisma.$transaction` with `Withdrawal` and `User` `FOR UPDATE` row locks:
     - `PENDING -> APPROVED` (`APPROVE`): validates `PENDING` state, blocks self-approval, records `processedAt` and `AuditLog` (`WITHDRAWAL_APPROVED`), notifies user.
     - `APPROVED -> PROCESSING` (`MARK_INITIATED` / `FLAG_EXCEPTION`): explicitly flags initiated bank transfers or uncertain payout holds (`WITHDRAWAL_PAYOUT_INITIATED` / `WITHDRAWAL_FLAGGED_EXCEPTION`).
     - `APPROVED | PROCESSING -> COMPLETED` (`MARK_PAID`): requires genuine non-placeholder bank/UPI UTR (`isValidPayoutReference`, 6–64 chars), enforces uniqueness of `adminNotes` across all `COMPLETED` withdrawals to block duplicate UTRs, sets `completedAt`, records `AuditLog` (`WITHDRAWAL_MARKED_PAID`), and notifies user. Never marks `COMPLETED` from `PENDING`.
     - `PENDING -> REJECTED` (`REJECT`): restricted strictly to `PENDING` payouts before disbursement approval/initiation; requires reason (`>= 3` chars), checks idempotency ledger guard, writes `LedgerType.DEBIT_REVERSAL` (`+amount`) once. Plain `REJECT` on `APPROVED` or `PROCESSING` is **blocked (`409 RECONCILIATION_REQUIRED`)** so initiated or uncertain payouts cannot auto-reverse balances.
     - `APPROVED | PROCESSING -> REJECTED` (`RECONCILE_RELEASE`): requires `bankVerifiedFailed === true`, valid non-placeholder `reconciliationRef` (`>= 6` chars), documented `reason` (`>= 12` chars), enforces dual-admin authorization (`403 DUAL_AUTHORIZATION_REQUIRED`) when `>= 2` admins exist and the initiator/flagger attempts self-reconciliation on `PROCESSING`, idempotently writes `DEBIT_REVERSAL`, and logs `WITHDRAWAL_RECONCILED_RELEASE`.
3. **Serialized Ledger Concurrency & Double-Entry Verification (`lib/services.ts`, `app/api/admin/referrals/route.ts`, `app/api/user/referrals/route.ts`):**
   - Added `SELECT ... FOR UPDATE` on `User` inside `processReferralReward` (post-lock duplicate credit check against parallel fulfillment/reconciliation retries), `reverseReferralReward` (serializing refund reversals against concurrent withdrawals), and `POST /api/admin/referrals` (auditing manual adjustments and preventing negative overdraft).
   - Fixed `GET /api/user/referrals` and `app/admin/page.tsx` to subtract `CREDIT_REVERSAL` when calculating net commissions and clamp user-facing `availableBalance` at `0` with `deficit`.
   - Added `verifyUserLedgerConsistency(userId)` to verify double-entry invariants across referral credits, reversals, active/settled/rejected withdrawals, and net balance.
4. **Hardened Customer Request Concurrency & Balance Guards (`lib/services.ts`, `app/api/withdrawals/route.ts`, `lib/validations.ts`):**
   - `requestWithdrawal` locks `User` (`SELECT ... FOR UPDATE`), blocks duplicate active withdrawals (`PENDING`, `APPROVED`, `PROCESSING`), reads `min_withdrawal_amount` consistently inside the transaction, enforces positive balance (`currentBalance > 0 && amount <= currentBalance`) accounting for refund reversals (`CREDIT_REVERSAL`), caps single requests at ₹1,00,000 and 2 decimals, atomically inserts `Withdrawal` + negative `LedgerType.DEBIT`, and logs `WITHDRAWAL_REQUESTED` with masked UPI (`maskUpiId`).
   - `POST /api/withdrawals` adds rate limiting (`checkRateLimit`: 10 req/60s per user + verified client IP) and schema validation.
4. **Upgraded Dashboards Without Browser Dialogs:**
   - `app/admin/withdrawals/page.tsx`: removed unsafe `prompt()` / `alert()` dialogs; added status summary cards, filter tabs, per-customer ledger/referral eligibility breakdown, self-request lock indicator, two-step inline **Approve** -> **Mark Paid (UTR required)** / **Hold** / **Reject (reason required)** controls, and expandable `AuditLog` history. Masked UPI post-settlement (`COMPLETED`/`REJECTED`).
   - `app/dashboard/withdrawals/page.tsx`: adapts dynamically to `withdrawalsEnabled`; displays deficit warning if refund reversals reduced net balance below zero; surfaces `Pending / In-Review`, `Completed Paid Out`, masked destination UPI, status badges, and bank UTR/rejection notes.
   - `app/admin/settings/page.tsx` & `app/api/admin/settings/route.ts`: added explicit `withdrawals_enabled` toggle (OFF by default), fixed silent fake-success catch block (`saveError` now surfaces errors honestly), and logged settings changes to `AuditLog`.

---

## 4. Database Changes

**Schema Migrations Required: NONE (Zero Breaking Schema Changes)**

All required models and enums already exist in `prisma/schema.prisma`:
- `WithdrawalStatus` (`PENDING`, `APPROVED`, `PROCESSING`, `COMPLETED`, `REJECTED`)
- `LedgerType` (`CREDIT`, `DEBIT`, `DEBIT_REVERSAL`, `CREDIT_REVERSAL`)
- `Withdrawal`, `EarningsLedger`, `AuditLog`, `Notification`, `PlatformSetting`

**Data Configuration Addition:**
- New optional `PlatformSetting` key: `withdrawals_enabled` (initialized by `scripts/bootstrap-admin.ts` to `"false"`, and read fail-closed as `false` when unset).

---

## 5. Files Modified & Created

### Modified Application & Script Files
- `app/(auth)/login/page.tsx` — role-based session redirect (`getSession()`), open-redirect guard on `callbackUrl`, removed `email.includes("admin")` check.
- `middleware.ts` — already-signed-in `ADMIN` redirected away from `/login`/`/signup` to `/admin`.
- `app/admin/page.tsx` — server-side `auth()` + `ADMIN` role enforcement (`redirect`).
- `scripts/bootstrap-admin.ts` — added `withdrawals_enabled: "false"` setting default and explicit `--promote-existing --confirm-email=<email>` promotion flow with `AuditLog`.
- `lib/validations.ts` — strengthened `withdrawalSchema` (finite check, max ₹1,00,000, max 2 decimals, trimmed/lowercased UPI regex).
- `lib/services.ts` — added `maskUpiId`, `isValidPayoutReference`, `isWithdrawalsEnabled`, hardened `requestWithdrawal`, `processReferralReward` & `reverseReferralReward` user-row `FOR UPDATE` locking, implemented `processAdminWithdrawalAction` (`MARK_INITIATED`, `RECONCILE_RELEASE` dual-admin/bank verification, `REJECT` blocked on `APPROVED`/`PROCESSING`), and added `verifyUserLedgerConsistency`.
- `app/api/admin/referrals/route.ts` — serialized manual ledger adjustments under `User FOR UPDATE`, added `REVERSED` display status, overdraft guard, and `ADMIN_LEDGER_ADJUSTMENT` `AuditLog`.
- `app/api/user/referrals/route.ts` & `app/admin/page.tsx` — subtracted `CREDIT_REVERSAL` from net earned metrics and clamped customer-facing `availableBalance` at `0` with `deficit`.
- `app/api/withdrawals/route.ts` — rate limiting, `withdrawals_enabled` gate, masked history & totals, `Cache-Control: no-store`.
- `app/api/admin/withdrawals/route.ts` — live DB `Role.ADMIN` check, eligibility & `AuditLog` enrichment, strict two-step state-machine `PATCH`, post-settlement UPI masking, `Cache-Control: no-store`.
- `app/api/admin/settings/route.ts` — added `withdrawalsEnabled` persistence (`false` default) and `PLATFORM_SETTINGS_UPDATED` audit log.
- `app/dashboard/withdrawals/page.tsx` — feature-gated withdrawal submission form, status/UTR table, deficit warning, `PENDING`/`APPROVED`/`PAID`/`REJECTED` display.
- `app/admin/withdrawals/page.tsx` — inline two-step approval & UTR settlement UI, eligibility panel, self-approval indicator, audit history viewer.
- `app/admin/settings/page.tsx` — `withdrawalsEnabled` toggle with operational warning and real error reporting (`saveError`).
- `scripts/integration/harness.ts` & `scripts/integration/phase2-hardening-regression.ts` — added `Withdrawal` / `AuditLog` tracking & teardown and live Neon Checks 6–10.

### Created Verification Files
- `scripts/test-admin-access.ts`
- `scripts/test-withdrawals-security.ts`
- `handover/ADMIN_ACCESS_AND_WITHDRAWAL_READINESS.md` (this report)
- `handover/STAGING_DEPLOYMENT_AND_VERIFICATION_PLAN.md`

---

## 6. Security Controls

| Control | Implementation |
|---|---|
| Server-side Admin Auth | `requireAdmin()` + `verifyLiveDbAdmin` DB query on admin withdrawal API; SSR `auth()` check in `app/admin/page.tsx`; `middleware.ts` edge gate |
| No Public Admin Escalation | `POST /api/auth/register` hardcodes `"USER"`; dev-store blocked in production & always `"USER"`; self-demotion blocked in `/api/admin/users` |
| Separation of Duties | `processAdminWithdrawalAction` returns `403 SELF_APPROVAL_FORBIDDEN` if `withdrawal.userId === adminUserId` |
| Row-Level Concurrency Locks | PostgreSQL `SELECT ... FOR UPDATE` on `User` and `Withdrawal` rows inside `prisma.$transaction` |
| Atomic Fund Reservation & Release | `DEBIT` (`-amount`) written transactionally with `PENDING` creation; `DEBIT_REVERSAL` (`+amount`) checked for idempotency on `REJECT` |
| Duplicate / Placeholder UTR Defense | `isValidPayoutReference` rejects empty/short/placeholder strings; DB query rejects UTRs already tied to `COMPLETED` withdrawals |
| Payout PII Protection | Full UPI VPA masked via `maskUpiId` in customer history, notifications, `EarningsLedger`, `AuditLog`, and completed/rejected admin rows |
| Safe Default Feature Gate | `withdrawals_enabled` defaults to `"false"` until explicitly enabled by authorized administrator |
| Abuse & Cache Controls | `checkRateLimit` on `POST /api/withdrawals`; `Cache-Control: no-store` on customer & admin withdrawal responses |

---

## 7. Tests Executed

*(Run on branch `fix/production-finalization-hardening` after final edits)*

1. **TypeScript Validation:**
   - Command: `.\node_modules\.bin\tsc.cmd --noEmit` -> **PASS** (Exit 0)
2. **Admin Access & Provisioning Suite:**
   - Command: `.\node_modules\.bin\tsx.cmd scripts/test-admin-access.ts` (mocked/local env) -> **15/15 PASSED**
3. **Withdrawal Security, Reconciliation & Double-Entry Suite:**
   - Command: `.\node_modules\.bin\tsx.cmd scripts/test-withdrawals-security.ts` (mocked lock/tx harness) -> **26/26 PASSED** (covers all 15 scenarios + Safety Check 1 blocking plain `REJECT` on `APPROVED`/`PROCESSING`, requiring bank verification & dual-admin `RECONCILE_RELEASE` + Safety Check 2 `verifyUserLedgerConsistency`)
4. **Core Razorpay, Seed & Auth Suites:**
   - `scripts/test-razorpay-fulfillment.ts` -> **PASS** (Exit 0)
   - `scripts/test-fulfillment-resilience-regression.ts` -> **PASS** (Exit 0)
   - `scripts/test-seed-hardening.ts` -> **8/8 PASSED**
   - `scripts/test-production-hardening-regression.ts` -> **23/23 PASSED**
   - `scripts/test-password-reset.ts` -> **18/18 PASSED**
5. **Live Disposable Neon PostgreSQL Integration Runner (`ep-old-waterfall-azz1r93i`):**
   - Command: `powershell -ExecutionPolicy Bypass -File .\scripts\run-integration-tests.ps1` -> **PASS**
     - Priority 1 Suite: **7/7 PASSED**
     - Phase 1 Launch Checks: **16/16 PASSED**
     - Phase 2 Hardening + Withdrawal + Reconciliation Suite: **12/12 PASSED** (concurrent reservation, double-reject single `DEBIT_REVERSAL`, self-approval `403`, two-step workflow + UTR uniqueness + `AuditLog`, refund deficit blocking, safe-off default, Check 11 initiated/uncertain payout auto-rejection blocked + dual-admin reconciliation, Check 12 concurrent reward retry locking & `verifyUserLedgerConsistency`)
   - Scoped cleanup verified `0` residual test rows.
6. **ESLint & Isolated Non-Production Build:**
   - ESLint (`app/admin/withdrawals/page.tsx`, `app/dashboard/withdrawals/page.tsx`, `app/admin/page.tsx`) -> **PASS** (Exit 0)
   - Command: `.\node_modules\.bin\next.cmd build --webpack` (with isolated mock `DATABASE_URL`/`AUTH_SECRET` overrides in env) -> **PASS** (`61/61` routes compiled cleanly)

---

## 8. Staging Readiness & Remaining Verification

- **Ready for Staging Deployment:** All code changes build cleanly and passed live disposable Neon integration tests.
- **Staging Checks Still Required After Merging to `staging`:**
  1. Deploy `fix/production-finalization-hardening` to `staging` and run end-to-end authenticated HTTP checks against `https://staging--tradegin.netlify.app`:
     - Admin login with an admin account whose email does **not** contain `"admin"` -> verify `/admin` landing + CRUD operations (eBook, Course, Category, Coupon, Order, Referral, Settings).
     - Toggle `withdrawals_enabled = true` on **Staging ONLY** via `/admin/settings` (or DB setting) -> verify two different admin users or an admin + test user complete `PENDING -> APPROVED -> PAID` with a test UTR, and another request undergoes `PENDING -> REJECTED` verifying ledger balance restoration.
     - Verify an ordinary `USER` cannot access `/admin` or `/api/admin/*`.
     - Reset `withdrawals_enabled = false` on staging unless staging acceptance keeps manual payouts open for testing.

---

## 9. Production Activation Plan, Risks, Rollback & Compliance (Task 5)

### A. Production Activation Prerequisites
Do **NOT** activate withdrawals in production until **all** of the following are approved and completed:
1. Promote/merge reviewed changes from `staging` to `master` cleanly (after explicit release approval).
2. Confirm two distinct `ADMIN` accounts (or confirm manual separation-of-duties rule: admin initiating payout review is distinct from any personal affiliate account).
3. Establish off-platform payout SOP: maker-checker review before UPI/NEFT bank transfer, verifying UTR directly from bank statement before clicking **Mark Paid**.
4. Confirm legal/tax readiness (see Section D below).
5. Enable `"withdrawals_enabled": "true"` only via `/admin/settings` (or audited SQL upsert) after authorization.

### B. Operational & Financial Risks
- **Manual Payout Mismatch:** If an admin sends money via bank/UPI app and clicks `Reject` instead of `Mark Paid` (or fails to copy exact UTR), the platform ledger would re-credit the user after cash left the bank account. Mitigation: mandatory **Approve** (locks eligibility prior to payment), **Hold (`PROCESSING`)** for uncertain transfers, strict bank-statement UTR verification prior to **Mark Paid**.
- **Late Buyer Refunds (Negative Ledger Deficit):** If a customer withdraws affiliate earnings and the referred buyer subsequently receives a Razorpay refund, `CREDIT_REVERSAL` brings net balance negative (`-rewardAmount`). System blocks further withdrawals (`balance <= 0`) until new commissions offset the deficit, but already-disbursed cash cannot be automatically clawed back from UPI. Mitigation: consider a future cooling-off window (e.g., 7–14 days exceeding refund eligibility) before commission becomes withdrawable.
- **No Automated RazorpayX Payouts:** Intentionally omitted. All transfers remain manual bank/UPI settlements recorded by UTR.

### C. Emergency Disable, Rollback & Reconciliation Procedure
1. **Instant Kill Switch (Zero Code Deploy Required):**
   - In `/admin/settings`, toggle **Manual Affiliate Withdrawals Activation** back to **DISABLED** (`withdrawals_enabled = "false"`). `POST /api/withdrawals` immediately fails closed with HTTP `403`.
2. **Code Rollback Safety:**
   - Because zero schema migrations were introduced, rolling back Netlify deployment to the prior release will not corrupt existing `Withdrawal`, `EarningsLedger`, or `AuditLog` records. Ensure `withdrawals_enabled` remains `"false"` if rolling back code to an earlier release without the two-step state machine.
3. **Reconciliation Audit Query Checklist:**
   - Every `Withdrawal` with status `PENDING`, `APPROVED`, or `PROCESSING` must have **1** matching `LedgerType.DEBIT` (`referenceId = withdrawal.id`) and **0** `DEBIT_REVERSAL` entries.
   - Every `Withdrawal` with status `REJECTED` must have **1** `DEBIT` and **1** matching `DEBIT_REVERSAL` (`referenceId = withdrawal.id`).
   - Every `Withdrawal` with status `COMPLETED` must have a unique, bank-verified UTR in `adminNotes` and a `WITHDRAWAL_MARKED_PAID` row in `AuditLog`.

### D. India Payout, Tax, KYC & Compliance Requirements (Pre-Launch Business Review)
Before opening live affiliate payouts in India, the business owner/CA/legal counsel should implement and verify operational compliance covering:
1. **Income Tax / TDS Compliance (Section 194H / Section 194O / Contractor Rules as applicable):** Commission/referral payouts above statutory annual thresholds may require PAN collection and TDS deduction + quarterly TDS filing (Form 26Q) before net payout. Currently TradeGin does **not** collect PAN or deduct TDS automatically in the withdrawal formula — payout amounts are gross ledger balances.
2. **KYC & AML Verification:** Currently users enter only a UPI ID (`@bank`) at request time without PAN, bank account beneficiary name verification, or Aadhaar/KYC document checks. Operating above micro-thresholds without KYC creates fraud/mule-account and chargeback risk.
3. **Terms of Service & Payout Policy Updates:** Update `/terms` and `/dashboard/withdrawals` guidelines to specify payout SLA (e.g., 3–7 business days), refund cooling-off rules, TDS/PAN requirements once active, and dispute handling.
4. **GST Reconciliation:** Verify tax treatment of net collected product revenue vs promotional referral commissions under business GST registration (if applicable).

---

## 10. Explicit Approval Required Next

1. Confirm target email & environment (`staging` first, then `production`) to run **one-time admin provisioning or account promotion** (`scripts/bootstrap-admin.ts`).
2. Authorize merging/pushing `fix/production-finalization-hardening` into `staging` for live staging HTTP E2E acceptance testing.
3. Explicitly advise whether `withdrawals_enabled` should remain `"false"` in production until TDS/KYC SOPs are finalized, or confirm approval for manual payout activation after staging tests pass.
