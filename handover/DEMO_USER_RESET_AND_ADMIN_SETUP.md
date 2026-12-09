# TradeGin V2 — Complete Demo User Reset & Fresh Admin Setup Plan

**Branch:** `fix/production-finalization-hardening`  
**Authorization State:** **READ-ONLY AUDIT & PREPARATION ONLY.** Zero records were modified or deleted in Staging (`ep-wandering-wildflower-az92prx9`) or Production (`ep-wispy-mouse-aoy7hklb`). No ADMIN accounts were created/promoted, no code was pushed/deployed, Razorpay credentials were untouched, and `withdrawals_enabled` remains disabled (`"false"`).

---

## 1. Important Admin Email Clarification Needed Before Execution

Your request specifies two different email addresses:
- Header: `ADMIN EMAIL : omkarshihare942@gmail.com`
- Phases 3 & 4: `vikrantr1026@gmail.com`

**Verified Read-Only Status Across Both Databases:**
- `omkarshihare942@gmail.com` &rarr; **NOT registered** on Staging (`available: true`) and **NOT registered** on Production (`available: true`).
- `vikrantr1026@gmail.com` &rarr; **NOT registered** on Staging (`available: true`) and **NOT registered** on Production (`available: true`).

Before promoting any account, please clarify whether you want **`omkarshihare942@gmail.com`**, **`vikrantr1026@gmail.com`**, or **both** (recommended when testing dual-admin withdrawal reconciliation!) registered and promoted to `ADMIN`.

---

## 2. Phase 1 — Read-Only Database Inventory (`scripts/phase1-user-reset-audit.ts`)

### Environment Summary

| Metric | Staging (`ep-wandering-wildflower-az92prx9` / `neondb`) | Production (`ep-wispy-mouse-aoy7hklb` / `neondb`) |
|---|---:|---:|
| **Total Registered Users** | **26** | **2** |
| Existing `ADMIN` Accounts | **2** (both synthetic staging test admins) | **0** |
| Existing `USER` Accounts | **24** | **2** (`testuser@gmail.com`, `tasktrader11@gmail.com`) |
| Users With Zero Financial / Protected Deps | **10** (8 `USER` + 2 synthetic test `ADMIN`) | **2** (`testuser@gmail.com`, `tasktrader11@gmail.com`) |
| Users With Financial / Referral / Ledger Deps | **16** | **0** |
| `Purchase` Total (`PAID` / `PENDING` / `FAILED`) | **20** (`9` / `6` / `5`) | **0** |
| `RefundRecord` | **0** | **0** |
| `CouponUsage` | **0** | **0** |
| `Referral` (`REWARDED`) | **6** | **0** |
| `EarningsLedger` (`CREDIT`) | **6** (Sum: ₹301) | **0** |
| `Withdrawal` | **0** | **0** |
| `WebhookEvent` (`PROCESSED`) | **8** (`5` `order.paid`, `2` `payment.failed`, `1` `payment.captured`) | **0** |
| `AuditLog` | **0** | **0** |
| `Notification` (User-scoped) | **13** | **0** |
| `Account` / `Session` / `VerificationToken` / `PasswordResetToken` / `LessonProgress` | **0** across all 5 | **0** across all 5 |

### Existing Financial Dependencies & Gateway Transaction Analysis
- **Production:** **Zero** purchases, payment IDs, webhook events, refunds, referrals, ledger entries, or withdrawals exist. Both `testuser@gmail.com` (`cmwee2d3w0001if09191qbb0q`, created `2026-11-13T02:59:56Z`) and `tasktrader11@gmail.com` (`cmweh1sk90001l009cdqtorov`, created `2026-11-13T04:23:28Z`) have empty financial/activity histories.
- **Staging:** Contains **20** `Purchase` rows (`9 PAID`, `6 PENDING`, `5 FAILED`), **6** `REWARDED` `Referral` rows, **6** `CREDIT` `EarningsLedger` rows (₹301 total), and **8** `PROCESSED` `WebhookEvent`s. At least one `PAID` purchase (`cmw1054620003jj09bt1oicyy`, ₹10, `order_TvnQJRnK...` / `pay_TvnUJuTgLH...`, `2026-11-03T18:09:09Z`) carries genuine Razorpay gateway identifiers (Razorpay TEST mode), alongside synthetic test IDs (`order_ref_*` / `pay_ref_*`). Because PostgreSQL foreign keys on `Purchase`, `Referral`, and `EarningsLedger` enforce `RESTRICT`, deleting those `16` `User` rows directly would violate referential integrity or force destructive deletion of captured payment/accounting history.

---

## 3. Tables Requiring Cleanup vs. Tables Preserved

| Classification | Tables | Action in Reset Procedure |
|---|---|---|
| **Demo User & Auth Cleanup Targets** | `User` (zero-dep accounts), `Session`, `PasswordResetToken`, `VerificationToken`, `Notification` (`userId IS NOT NULL`), `LessonProgress`, `Account` | Delete cleanly inside per-user transactions (zero-dep `User` rows deleted; auth/notification/progress rows cleared for all demo accounts) |
| **Financial & Accounting History (MUST PRESERVE)** | `Purchase`, `RefundRecord`, `CouponUsage`, `Referral`, `EarningsLedger`, `Withdrawal`, `WebhookEvent`, `AuditLog`, plus `User` rows referenced by financial history | **NEVER delete.** Financial `User` rows are **archived in-place** (`email = archived+<userId>@demo-reset.tradegin.invalid`, `name = "Archived Demo Account"`, `passwordHash = null`, `role = USER`, sessions/tokens wiped) + logged via `DEMO_FINANCIAL_USER_ARCHIVED` in `AuditLog`. Preserves 100% FK integrity and payment/accounting history while freeing all original emails and preventing login. |
| **Catalog, Content & Platform Config (MUST PRESERVE)** | `Category` (Staging: 1), `Ebook` (Staging: 7), `Course`, `CourseLesson`, `Coupon`, `Strategy`, `Article`, `PlatformSetting`, `ReferralEligibility`, global `Notification` (`userId IS NULL`) | **100% Untouched.** Verified pre- and post-reset count equality (`preservedCatalogIntact`). |

---

## 4. Phase 2 — Backup & Restore Plan

Because local `pg_dump` is absent and Neon CLI (`neon`) is not browser-authenticated in this terminal session, perform **both** layers before any reset execution:

### Layer A — Portable Pre-Reset Logical Snapshot (`scripts/backup-database-snapshot.ts`)
Exports all 24 Prisma tables into a timestamped JSON file under gitignored `backups/` with verified read-back counts and SHA-256 checksum:
```powershell
# Staging backup:
.\node_modules\.bin\tsx.cmd scripts/backup-database-snapshot.ts --target=staging --env=.env.staging.local

# Production backup (only when Phase 5 is separately authorized):
.\node_modules\.bin\tsx.cmd scripts/backup-database-snapshot.ts --target=production --env=.env.production.local
```

### Layer B — Neon Instant Branch Snapshot (Recommended Point-in-Time Restore)
1. Open Neon Console &rarr; Project &rarr; select branch (`staging` `ep-wandering-wildflower-az92prx9` or `production` `ep-wispy-mouse-aoy7hklb`).
2. Create an instant pre-reset backup branch (e.g., `pre-demo-user-reset-2026-12-09`) or record current timestamp/LSN for Neon Time Travel restore.
3. **Restore Confirmation:** Confirm both (a) the Neon Console backup branch loads and passes row-count inspection and (b) `backups/<target>-pre-reset-*.json` read-back succeeds with valid SHA-256 before passing `--execute` to `reset-demo-users.ts`.

---

## 5. Phase 3 — Deterministic Staging Reset Procedure (`scripts/reset-demo-users.ts`)

### Safety & Idempotency Features Verified (`scripts/test-demo-reset-dryrun.ts`: 6/6 PASSED)
- Defaults to **dry-run mode** (`--execute` required to mutate).
- Verifies target endpoint substring (`ep-wandering-wildflower-az92prx9` for staging; `ep-wispy-mouse-aoy7hklb` for production) AND live PostgreSQL `SELECT current_database(), current_user`.
- Requires `--confirm-host=ep-wandering-wildflower-az92prx9` and `--backup-ref=<verified-backup-id>` to run `--execute`.
- Validates post-reset integrity automatically: `orphanedLessonProgressCount === 0`, `orphanedPurchasesCount === 0`, `preservedCatalogIntact === true`, `activeNonArchivedUsers === 0`, and checks case-insensitive availability of `omkarshihare942@gmail.com` and `vikrantr1026@gmail.com`.

### Exact Staging Commands (DO NOT RUN UNTIL APPROVED)

```powershell
# Step 1: Take and verify Staging backup (copy emitted SHA-256 / filename)
.\node_modules\.bin\tsx.cmd scripts/backup-database-snapshot.ts --target=staging --env=.env.staging.local

# Step 2: Run Staging dry-run (verifies exact table counts & target host, zero writes)
.\node_modules\.bin\tsx.cmd scripts/reset-demo-users.ts --target=staging --env=.env.staging.local --include-staging-test-admins

# Step 3: Execute Staging reset (ONLY after reviewing Step 2 dry-run output and approval)
.\node_modules\.bin\tsx.cmd scripts/reset-demo-users.ts `
  --target=staging `
  --env=.env.staging.local `
  --include-staging-test-admins `
  --confirm-host=ep-wandering-wildflower-az92prx9 `
  --backup-ref="<staging-backup-filename-or-neon-snapshot>" `
  --execute
```

### Expected Post-Reset State (Observed in Live Staging Dry-Run)
- **Active loginable demo accounts:** `0` (`hardDeletedUsers = 10` [8 non-financial `USER` + 2 synthetic test `ADMIN`], `archivedFinancialUsers = 16` non-loginable tombstones).
- **Preserved Staging financial & webhook records:** `20` `Purchase`s, `6` `Referral`s, `6` `EarningsLedger` rows (₹301), `8` `WebhookEvent`s, plus immutable reset `AuditLog`s (`16` `DEMO_FINANCIAL_USER_ARCHIVED` + `10` `DISPOSABLE_DEMO_USER_DELETED`).
- **Preserved Staging catalog:** `1` `Category`, `7` `Ebook`s (`preservedCatalogIntact = true`).
- **Cleared transient/user-scoped records:** `13` user-scoped `Notification`s.
- **Email availability:** Both `omkarshihare942@gmail.com` and `vikrantr1026@gmail.com` remain `available: true` for fresh signup.

---

## 6. Phase 4 — Fresh Staging ADMIN Setup Procedure

*(Execute ONLY after Staging reset approval AND deployment of the reviewed `fix/production-finalization-hardening` fixes to `staging`)*

1. **Deploy Reviewed Code to `staging`:** Complete staging release authorization and push `staging` to Netlify (`https://staging--tradegin.netlify.app`).
2. **Fresh Registration Over HTTPS:** Owner visits `https://staging--tradegin.netlify.app/signup`, registers the approved email (`omkarshihare942@gmail.com` and/or `vikrantr1026@gmail.com`) with a strong unique password (**never hardcoded or shared**). Confirm customer dashboard login works.
3. **Verify Email Ownership:** Verify the owner controls the registered inbox (via email ownership confirmation or Resend password-reset/verification check if configured on staging).
4. **Promote Verified Account Using `scripts/bootstrap-admin.ts`:**
   ```powershell
   # Dry-run verification first:
   $env:ADMIN_EMAIL="<confirmed-registered-email>"
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=.env.staging.local --promote-existing --confirm-email=<confirmed-registered-email>

   # Authorized promotion execution:
   .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=.env.staging.local --promote-existing --confirm-email=<confirmed-registered-email> --execute
   ```
   This also initializes missing `PlatformSetting` defaults cleanly (including `withdrawals_enabled = "false"`).
5. **Verify Access & Isolation:**
   - Log out and sign back in at `/login` so JWT refreshes to `role: "ADMIN"`.
   - Confirm automatic redirect lands on `/admin`, overview SSR stats load cleanly, and `/api/admin/*` routes succeed.
   - Sign in with a separate test `USER` account and confirm `/admin` redirects to `/dashboard` and `/api/admin/*` returns HTTP `403`.

---

## 7. Phase 5 — Separate Production Reset Plan & Risk Controls

**Production State Observed:** `ep-wispy-mouse-aoy7hklb` contains `2` Class A demo accounts (`testuser@gmail.com`, `tasktrader11@gmail.com`), `0` `ADMIN`s, `0` purchases, `0` referrals, `0` ledger entries, and `0` catalog items.

### Exact Production Commands (DO NOT RUN UNTIL STAGING SUCCEEDS + SEPARATE EXPLICIT OWNER APPROVAL)
```powershell
# 1. Create Neon instant backup branch in Neon Console AND logical JSON backup:
.\node_modules\.bin\tsx.cmd scripts/backup-database-snapshot.ts --target=production --env=.env.production.local

# 2. Mandatory dry-run verification against Production host:
.\node_modules\.bin\tsx.cmd scripts/reset-demo-users.ts --target=production --env=.env.production.local

# 3. Execute Production reset (only after NEW explicit approval confirming exact count=2):
.\node_modules\.bin\tsx.cmd scripts/reset-demo-users.ts `
  --target=production `
  --env=.env.production.local `
  --confirm-host=ep-wispy-mouse-aoy7hklb `
  --backup-ref="<prod-backup-filename-or-neon-snapshot>" `
  --confirm-production-reset `
  --execute
```

### Production-Specific Risks & Approval Gates
1. **Irreversible Identity Deletion:** Unlike staging's 16 archived accounts, both production accounts have zero financial dependencies and will be hard-deleted (`DISPOSABLE_DEMO_USER_DELETED` audit row retained with `userId: null`). Any active browser sessions or passwords for `testuser@gmail.com` and `tasktrader11@gmail.com` will stop working immediately.
2. **Minimum Dual-Control Requirement Before Promoting Code & Resetting Production:**
   - Staging reset, staging deployment, and staging ADMIN login/checkout E2E must be completed and signed off first.
   - Fresh pre-reset backup (`backups/production-pre-reset-*.json` + Neon branch snapshot) must be verified immediately prior to execution.
   - Production currently has `0` `PlatformSetting` rows and `0` catalog records; running `bootstrap-admin.ts` during production ADMIN provisioning will initialize safe defaults (`withdrawals_enabled = "false"`).
   - Separate explicit approval is required for: (a) Staging reset execution, (b) Staging deployment, (c) Staging ADMIN promotion email, (d) Production reset execution, and (e) Production ADMIN promotion email.
