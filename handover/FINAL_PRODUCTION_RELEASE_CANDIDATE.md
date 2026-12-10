# TradeGin V2 — Final Production Release Candidate Runbook

**Deadline:** 10 December 2026, 6:00 PM IST  
**Deployed Production URL:** https://tradegin.netlify.app (`master` @ `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d` / Neon host `ep-wispy-mouse-aoy7hklb`)  
**Verified Staging URL:** https://staging--tradegin.netlify.app (`staging` @ `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d` / Neon host `ep-wandering-wildflower-az92prx9`)

---

## 1. Deployed Release Identification & Diff Summary

- **Deployed Production & Staging Commit (`master` fast-forwarded cleanly):** `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d`
- **Production Netlify Deploy (Active LIVE):** `6b199d35dbfa5a30054d749a` (`state: ready`)
- **Rollback Baseline Commit (`master` prior):** `b6c75f893c43ae9295c1162702c1d872d224f41f` (Netlify Deploy ID: `6ae740d456127a90fa53a29b`)
- **Schema / Migration Diff (`b6c75f8..1f32625 -- prisma/`):** Empty (`0` schema changes; `6/6` applied migrations on Production `ep-wispy-mouse-aoy7hklb` confirmed compatible)
- **Secret Scan (`git diff b6c75f8..1f32625`):** `0` leaked keys, secrets, or database credentials found.

---

## 2. Verification Summary Across Engineering & QA

- **Security Advisories (`npm audit --omit=dev` & full audit):** `0` vulnerabilities (`next` upgraded to `16.5.1`, `eslint-config-next` to `16.5.1`, `zod` & `follow-redirects` resolved via `npm audit fix`).
- **Build & Static Checks:**
  - `tsc --noEmit`: Passed (`0` errors)
  - Isolated `next build --webpack`: Passed (`61/61` static routes)
  - Targeted ESLint on all modified/new auth, middleware, referral & test files: Passed (`0` errors, `0` warnings; pre-existing repo lint debt documented separately without compiler/runtime blockers)
- **Automated Suites (Isolated Production Build `next start` + Disposable Neon `ep-old-waterfall-azz1r93i`):**
  - `scripts/test-login-middleware-regression.ts`: `21/21` passed
  - `scripts/test-e2e-marketplace-admin.ts`: `37/37` passed (covers enabled/disabled withdrawal lifecycle & negative settings rejection)
  - `scripts/run-integration-tests.ps1`: `37/37` passed (`7` Priority 1 + `16` Phase 1 + `14` Phase 2 Hardening including refund-while-pending deficit guard & chargeback revocation)
  - Security & unit suites: `test-admin-access.ts` (`15/15`), `test-withdrawals-security.ts` (`29/29`), `test-razorpay-fulfillment.ts` (`79/79`, run on fulfillment/webhook edits before final UI/doc commit), `test-fulfillment-resilience-regression.ts` (`9/9`), `test-production-hardening-regression.ts` (`23/23`), `test-password-reset.ts` (`18/18` offline lifecycle), `test-demo-reset-dryrun.ts` (`8/8`)
- **Live Production Verification (`https://tradegin.netlify.app`):**
  - `31/31` HTTPS smoke checks passed (`200` on public/catalog/legal/CSRF routes with `CSP` & `XFO: DENY`, `307` on protected dashboards, `401` on all private APIs, `400` on invalid webhook HMAC, `[]` empty public catalog with zero staging test leakage).
  - Pre-deployment production backup `backups/production-pre-reset-2026-12-09T18-20-17-791Z.json` (SHA-256 `b48ca624330d78da69b2fe66817319c8d1aa2d5649ea46dcd1fb0f1d434d817f`) restore-verified (`restoreVerified: true`, `2` production `USER` rows preserved untouched).

---

## 3. Payment Go / No-Go Checklist

| Gate | Status | Notes |
| --- | --- | --- |
| Server-side product price & coupon lookup | GO | Verified in `create-order` (`37/37` E2E + `37/37` DB integration) |
| HMAC-SHA256 `/api/checkout/razorpay/verify` | GO | Constant-time compare, rejects tampered signatures (`400`) & `simulated: true` (`403`) |
| Webhook signature + `WebhookEvent` lease idempotency + chargebacks | GO | Rejects invalid HMAC (`400`); concurrent/duplicate deliveries grant strictly 1 purchase & 1 commission; `payment.dispute.lost` revokes access & reverses referral |
| Production LIVE Razorpay env vars in Netlify | **BLOCKED (UNVERIFIED PREFIX)** | `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`****************jQ5W`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` present in `production` context; owner must confirm `rzp_live_` prefix & webhook `payment.dispute.*` subscription + 1 controlled LIVE test |
| Hosted Razorpay TEST Checkout interactive UAT (`pay_...`) | GO | Verified on Staging `order_UA0fWSxBlnS6C3` / `pay_UA0mmRbExBWbVl` |
| Withdrawals safe-off toggle (`withdrawals_enabled`) | **PAUSED (SAFE-OFF)** | Production kept disabled until `omkarshihare942@gmail.com` signs up, is promoted `ADMIN`, and verifies `/admin` operations |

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

## 5. Executed Backup, Deployment & Pending Owner Actions

1. **Completed:** Fresh production backup `backups/production-pre-reset-2026-12-09T18-20-17-791Z.json` (SHA-256 `b48ca624330d78da69b2fe66817319c8d1aa2d5649ea46dcd1fb0f1d434d817f`, `restoreVerified: true`), exact `master` fast-forward to `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d`, Netlify production deploy `6b199d35dbfa5a30054d749a` (`ready`), `2` existing production `USER` records (`testuser@gmail.com`, `tasktrader11@gmail.com`) preserved untouched, `31/31` HTTPS smoke checks passed.
2. **Pending Owner Registration & Promotion:** Register `omkarshihare942@gmail.com` at https://tradegin.netlify.app/signup, confirm ownership, and authorize running `bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute` (do NOT promote `mkarshihare942@gmail.com`).
3. **Pending Commercial Launch Gates:** Confirm Razorpay **LIVE** key prefix (`rzp_live_`) & webhook (`payment.dispute.*`), enable `withdrawals_enabled = true` via `/admin/settings` only after ADMIN onboarding & payout readiness confirmation, publish real catalog products & `/admin/settings` support contacts, and complete 1 controlled LIVE checkout.
