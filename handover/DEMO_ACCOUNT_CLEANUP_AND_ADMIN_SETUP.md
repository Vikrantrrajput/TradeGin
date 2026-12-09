# TradeGin V2 — Demo Account Audit, Safe Email Release & Admin Setup Procedure

**Branch:** `fix/production-finalization-hardening`  
**Audit Execution State:** Strictly read-only across `staging` and `production`. Zero actual user accounts were deleted, anonymized, or promoted. Zero production data, withdrawals, or deployments were modified.

---

## 1. Phase 1 — Read-Only Database Account Audit

Audited separately via [audit-accounts-readonly.ts](file:///d:/PBL%20Project/TadeGin/tradegin/scripts/audit-accounts-readonly.ts) against isolated `.env.staging.local` and `.env.production.local` targets without querying password hashes, tokens, or payment secrets.

### Summary Counts

| Metric | Staging (`ep-wandering-wildflower-az92prx9`) | Production (`ep-wispy-mouse-aoy7hklb`) |
|---|---:|---:|
| **Total Users** | **26** | **2** |
| **Class A — Disposable (No financial/referral/audit deps)** | **8** | **2** |
| **Class B — Protected Financial / Dependency History** | **16** | **0** |
| **Class C — Existing Administrator (`ADMIN`)** | **2** | **0** |
| **Class D — Uncertain (Manual Review)** | **0** | **0** |
| **Case-Insensitive Email Duplicate Groups** | **0** | **0** |

### Relational Constraints Observed (`prisma/schema.prisma`)
- **Blocking Foreign Keys:** `Purchase`, `CouponUsage` (`Restrict`), `RefundRecord` (`Restrict` on `Purchase`), `Referral` (`referrerId` / `referredUserId`), `User.referredById` (self-relation), `EarningsLedger`, `Withdrawal`, `AuditLog` (`userId`).
- **Cascade Relations:** `Account`, `Session`, `PasswordResetToken`, `Notification`.
- **Unconstrained Tables Requiring Explicit Cleanup/Audit:** `LessonProgress` (`userId` indexed without FK — would orphan if not explicitly deleted) and `VerificationToken` (`identifier` email string — must be matched case-insensitively).
- **Case Sensitivity:** Registration (`POST /api/auth/register`) and NextAuth login (`lib/auth.ts`) normalize `email.toLowerCase().trim()`, while Prisma `User.email` is a plain `String @unique`. Cleanup queries must filter with `mode: "insensitive"`.

---

### Exact Accounts Requiring Owner Review & Confirmation

#### Production Accounts (`ep-wispy-mouse-aoy7hklb`) — 2 Accounts Total
| User ID | Email | Role | Created At (UTC) | Financial / Dependency History | Class |
|---|---|---|---|---|---|
| `cmwee2d3w0001if09191qbb0q` | `testuser@gmail.com` | `USER` | `2026-11-13T02:59:56Z` | 0 purchases, 0 refunds, 0 referrals, 0 ledger (₹0), 0 withdrawals, 0 progress | **A** (Needs explicit owner confirmation) |
| `cmweh1sk90001l009cdqtorov` | `tasktrader11@gmail.com` | `USER` | `2026-11-13T04:23:28Z` | 0 purchases, 0 refunds, 0 referrals, 0 ledger (₹0), 0 withdrawals, 0 progress | **A** (Needs explicit owner confirmation) |

*(Note: Production currently has **0** `ADMIN` accounts and **0** accounts with paid/financial history.)*

#### Staging Accounts (`ep-wandering-wildflower-az92prx9`) — 26 Accounts Total

**A. Owner-Pattern Accounts on Staging (Explicit Review Required)**
| User ID | Email | Role | Created At (UTC) | History Summary | Class | Cleanup Guidance |
|---|---|---|---|---|---|---|
| `cmvf6l22q0001fqa03h3j7wp7` | `vikrantramsinghrajput2004@gmail.com` | `USER` | `2026-10-19T11:38:35Z` | 0 purchases, 0 referrals, 0 ledger (₹0), 0 withdrawals, 0 progress | **A** | Safe to delete via `delete-disposable` if owner confirms |
| `cmvy3y6ip0001kt09c0ua9g7o` | `vikrantr810@gmail.com` | `USER` | `2026-11-01T17:32:26Z` | 4 purchases (0 PAID), **1 referral made**, **1 referee (`cmw0zr05m0001l809iznjgvtl`)**, **1 ledger entry (₹1)**, 1 notification | **B** | **DO NOT DELETE.** Use account recovery (`reset-password`) or `archive-release` if email must be freed |
| `cmw0zr05m0001l809iznjgvtl` | `vikrant@gmail.com` | `USER` | `2026-11-03T17:58:11Z` | 3 purchases (**1 PAID / 1 entitlement**), **1 received referral** (`referredById = cmvy3y6ip0001kt09c0ua9g7o`), 3 notifications | **B** | **DO NOT DELETE.** Use account recovery or `archive-release` if email must be freed |

**B. Synthetic `@staging.tradegin.internal` Disposable Accounts (Class A — 7 Accounts)**
- `cmvxm06uz0000fqywf3tsil6l` (`disposable-customer-1793524206506@staging.tradegin.internal`)
- `cmvxm23100000fq144psyr8oy` (`disposable-customer-1793524294852@staging.tradegin.internal`)
- `cmvy563qr0001lf09ck39s9jw` (`regression-user-1793527411323@staging.tradegin.internal`)
- `cmvyszdcx000hfq2gr2svkzp1` (`stage-admin-1793596385460@staging.tradegin.internal`, role=`USER`)
- `cmvyt141j000dfq0sz7aeus9t` (`stage-admin2-1793596467052@staging.tradegin.internal`, role=`USER`)
- `cmw0gre78000qfqjk3nyj3u2c` (`stage-admin-1793696757501@staging.tradegin.internal`, role=`USER`)
- `cmw0ke1db000qfql8f2c3ax0y` (`stage-admin-1793702842316@staging.tradegin.internal`, role=`USER`)

**C. Synthetic `@staging.tradegin.internal` Accounts With Financial/Referral History (Class B — 14 Accounts — Preserve or `archive-release` Only)**
- `cmvxm2l130000fqsoqd9td2dk`, `cmvxm2s7w0008fqsobwzxxje1`, `cmvxm2s9j000afqsozcsy8qw3`, `cmvyq07w30001jp09ct51xpwl`, `cmvysz8ah0006fq2g342u0roy`, `cmvysz8fh0008fq2gbiuxstb5`, `cmvyt0z8u0002fq0sb41jpxbk`, `cmvyt0zeo0004fq0srj6afuun`, `cmw0gr98i000ffqjkemvi67ne`, `cmw0gr9e0000hfqjk6n9wr7nl`, `cmw0kdwig000ffql8e3zthy65`, `cmw0kdwnp000hfql83ytzp2h8`, `cmw0xzt600001ku09vdalido6`, `cmw11maww0001jw09q2qs6zoj`.

**D. Existing Staging Administrators (Class C — 2 Protected Accounts)**
- `cmvxm2taw000ffqsoczwj7wf6` (`disposable-admin-1793524328899@staging.tradegin.internal`, `ADMIN`)
- `cmw0hfeud0000fq9wk798bk1y` (`staging-admin@tradegin.internal`, `ADMIN`)

---

## 2. Phase 2 — Safe Cleanup Design ([safe-account-cleanup.ts](file:///d:/PBL%20Project/TadeGin/tradegin/scripts/safe-account-cleanup.ts))

### Cleanup Rules Enforced in Code
1. **Dry-Run Default & Explicit Allowlist:** Refuses execution without `--allowlist-ids` or `--allowlist-emails` (no wildcard or bulk `deleteMany({})`). Mutations require `--execute` and `--owner-proof="<authorization-ref>"` (`>= 6` chars).
2. **Production Safety Gate:** Any target database matching `ep-wispy-mouse-aoy7hklb` is rejected unless `--confirm-production` is explicitly passed.
3. **Mode 1 — `delete-disposable` (Class A Only):**
   - Acquires `SELECT ... FOR UPDATE` on `User`.
   - Unconditionally blocks `Role.ADMIN` and blocks any user with `Purchase`, `CouponUsage`, `EarningsLedger`, `Withdrawal`, `Referral`, `referees`, `referredById`, `AuditLog`, `LessonProgress`, or OAuth `Account`.
   - Cleans matching case-insensitive `VerificationToken`, writes `DISPOSABLE_ACCOUNT_DELETED` to `AuditLog` (`userId: null`), and deletes the `User` row (releasing the email for fresh registration under a brand-new `cuid()` ID).
4. **Mode 2 — `archive-release` (For Class B Accounts Only If Email Must Be Freed Without Deleting Financial History):**
   - Preserves `User.id` and **all** purchases, referrals, ledger entries, withdrawals, and `AuditLog` records untouched.
   - Tombstones `email` to `archived+<userId>+<timestamp>@released.tradegin.invalid`, sets `passwordHash: null`, clears `Session`, `PasswordResetToken`, and case-insensitive `VerificationToken`, and records `ACCOUNT_EMAIL_RELEASED_ARCHIVE` in `AuditLog`.
   - *(Note: If the owner simply wants to access an existing Class B account rather than register fresh with that email, prefer password recovery instead of archiving.)*

### Rollback & Recovery Procedure
- **Before executing any cleanup in Staging or Production:** Take a Neon instant branch snapshot (`neonctl branches create`) or timestamped `pg_dump` backup (`--no-owner --format=custom`) of the target branch.
- Because financial audit logs and Class B histories are never deleted, an `archive-release` can also be manually inspected via `AuditLog` (`ACCOUNT_EMAIL_RELEASED_ARCHIVE`) and reversed if needed before a new account registers that email.

---

## 3. Phase 3 — Staging Simulation Verification ([test-staging-cleanup-simulation.ts](file:///d:/PBL%20Project/TadeGin/tradegin/scripts/test-staging-cleanup-simulation.ts))

Executed against Staging Neon (`ep-wandering-wildflower-az92prx9`) using **temporary simulation accounts only** (zero existing accounts or admins touched):

- **Command:** `.\node_modules\.bin\tsx.cmd scripts/test-staging-cleanup-simulation.ts`
- **Result:** **6/6 PASSED**
  1. Dry-run identified Class A target as deletable and blocked Class B financial + Class C `ADMIN` accounts.
  2. `delete-disposable` removed only Class A user + `Notification` + uppercase `VerificationToken`; Class B and `ADMIN` preserved intact.
  3. Case-insensitive email lookup confirmed released email available.
  4. Fresh registration with the released email issued a new distinct `User.id` and verified `bcryptjs` login.
  5. `archive-release` on Class B freed the email while preserving `User.id`, `Purchase`, and `EarningsLedger` links intact.
  6. Teardown restored Staging DB to its exact baseline (`26` users, `2` admins, unchanged purchases & ledger counts).

---

## 4. Phase 4 — Owner Account Release & ADMIN Provisioning SOP

> Execute ONLY after explicit owner confirmation of the exact email(s), ownership proof, and target environment (`staging` first, then `production`).

1. **Confirm Email & Ownership:** Owner identifies which existing email(s) to reuse (e.g., Class A `vikrantramsinghrajput2004@gmail.com` on Staging, or `testuser@gmail.com` / `tasktrader11@gmail.com` on Production; or for Class B `vikrant@gmail.com` / `vikrantr810@gmail.com` on Staging, choose either password reset or `archive-release`).
2. **Pre-Cleanup Backup:** Create a Neon snapshot/backup of the target database branch.
3. **Dry-Run Cleanup Preview:**
   ```powershell
   .\node_modules\.bin\tsx.cmd scripts/safe-account-cleanup.ts --env=<.env.staging.local|.env.production.local> --allowlist-emails=<selected-email> --mode=<delete-disposable|archive-release>
   ```
4. **Execute Approved Release:**
   ```powershell
   .\node_modules\.bin\tsx.cmd scripts/safe-account-cleanup.ts --env=<env-file> --allowlist-emails=<selected-email> --mode=<mode> --owner-proof="<approval-ref>" --execute [--confirm-production]
   ```
5. **Fresh Registration:** Owner visits `/signup` over HTTPS, registers a fresh `USER` account with their chosen email and strong password (minting a brand-new `User.id`), and verifies customer login works.
6. **Promote Verified Account to `ADMIN`:**
   - **Dry Run:**
     ```powershell
     $env:ADMIN_EMAIL="<registered-owner-email>"
     .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file> --promote-existing --confirm-email=<registered-owner-email>
     ```
   - **Execute (with explicit target confirmation):**
     ```powershell
     .\node_modules\.bin\tsx.cmd scripts/bootstrap-admin.ts --env=<env-file> --promote-existing --confirm-email=<registered-owner-email> --execute
     ```
7. **Verify Access & Security:**
   - Log out (if logged in during `/signup`) and sign back in at `/login` so the new JWT contains `role: "ADMIN"`.
   - Confirm automatic redirect to `/admin`, SSR overview loads cleanly, and `/api/admin/*` routes succeed.
   - Confirm a separate regular `USER` account is redirected to `/dashboard` on `/admin` and receives HTTP `403` on `/api/admin/withdrawals`.

---

## 5. Stop Notice & Required Owner Confirmation

Per instructions, **no real accounts were modified, deleted, or promoted**, and **no staging/production deployment or withdrawal activation was performed**.

To proceed, please confirm:
1. Exact email address(es) and environment (`staging` and/or `production`) you own and authorize releasing (`Class A` delete vs `Class B` archive-release).
2. Which registered email should be promoted to `ADMIN` on `staging` (and separately whether you want a second staging `ADMIN` for testing dual-admin withdrawal reconciliation).
