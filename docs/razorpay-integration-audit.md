# TradeGin — Razorpay Integration: Pre-Implementation Audit Report

**Date:** October 9, 2026  
**Project:** TradeGin (Digital eBooks & Trading Courses Platform)  
**Technology Stack:** Next.js 16 (App Router / Turbopack), TypeScript 5, React 19, PostgreSQL, Prisma ORM, NextAuth v5  
**Audit Status:** Complete — Pre-Implementation Assessment  

---

## Executive Summary

This pre-implementation audit examines the existing architecture, database schema, authentication flow, payment mechanisms, content entitlement rules, and referral commission lifecycle of the TradeGin platform. The objective is to evaluate readiness for production-grade Razorpay integration for INR payments, identify what is already verified, pinpoint missing components, highlight security and operational gaps, and provide a minimal, non-breaking implementation roadmap.

**Key Verdict:**
- Core order creation and client-side modal checkout with Razorpay SDK are partially wired and hardened with server-authoritative pricing and HMAC SHA-256 signature checking.
- **Critical Missing Piece:** There is **no Razorpay Webhook Handler** (`/api/webhooks/razorpay`). If a user closes their browser or loses connectivity after completing payment at Razorpay before the client-side redirect completes, orders remain unfulfilled and referral commissions are not processed.
- **Schema Debt:** Razorpay order and payment IDs are currently stored in `stripePaymentId` and `stripeSessionId` columns on the `Purchase` model. Dedicated Razorpay fields and webhook secret configurations are missing.

---

## 1. Project Architecture

| Component | Current State | Audit Status | Notes |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js 16.3.8 (Turbopack enabled) | **VERIFIED** | App Router (`app/` directory), React Server Components + Client Components |
| **Language & Typing** | TypeScript 5.x (`tsconfig.json` strict) | **VERIFIED** | Comprehensive type safety, path alias `@/*` mapped to `./*` |
| **UI & Styling** | TailwindCSS v4, Radix UI primitives, Lucide Icons | **VERIFIED** | Dark/light theme, custom financial dashboard layouts |
| **ORM & Database** | Prisma ORM v6.4.1 targeting PostgreSQL | **VERIFIED** | Connected via `DATABASE_URL` in `prisma/schema.prisma` |
| **State & Data Fetching**| TanStack React Query v5, Zustand v5 | **VERIFIED** | Client caching, responsive state management |
| **Payment SDKs** | `razorpay` v2.9.8, `stripe` v23.0.0 | **VERIFIED** | Both installed in `package.json` |
| **Test Framework** | None installed (No Jest/Vitest/Playwright) | **MISSING** | No automated tests exist in `package.json` |

---

## 2. Authentication & Server-Side Authorization

| Area | Current Implementation | Audit Status |
| :--- | :--- | :--- |
| **Auth Provider** | NextAuth.js v5 (`5.0.0-beta.32`), JWT session strategy | **VERIFIED** |
| **Session Config** | 7-day JWT max age; custom pages (`/login`, `/signup`) in `lib/auth.ts` | **VERIFIED** |
| **User Identification** | `auth()` helper returns `session.user` containing `id`, `email`, `role`, and `referralCode` | **VERIFIED** |
| **Middleware Gatekeeper** | `middleware.ts` guards `/dashboard/*` and `/admin/*` routes | **VERIFIED** |
| **Checkout Auth Verification** | `/api/checkout/razorpay/create-order` calls `await auth()` and enforces `session?.user?.id` before allowing order initiation | **VERIFIED** |

### User Lookup Flow in Checkout
When a user clicks "Enroll Now" or "Buy eBook":
1. The client sends a POST request to `/api/checkout/razorpay/create-order`.
2. The endpoint executes `const session = await auth();`. If `!session?.user?.id`, it halts immediately with `401 Unauthorized`.
3. The server uses `session.user.id` to bind the pending purchase, preventing cross-user purchase spoofing.

---

## 3. Database Models & Schema Audit

Prisma schema inspected at `prisma/schema.prisma`. Target database: **PostgreSQL**.

### Requested Models Comparison Table

| Requested Model | Existence in Schema | Actual Model Name | Fields & Relationships |
| :--- | :--- | :--- | :--- |
| **User** | **VERIFIED** | `User` | `id`, `name`, `email`, `passwordHash`, `role` (`USER`/`ADMIN`), `referralCode`, `referredById` (self-relation), relations to `purchases`, `ledgerEntries`, `withdrawals`, `referralsMade`, `referralReceived`. |
| **Product** | **MISSING** (Split) | Split into `Ebook` & `Course` | No unified `Product` table. Instead, items are distinct `Ebook` and `Course` models. The `Purchase` model stores `productId` (String) and `productType` (`EBOOK` \| `COURSE`). |
| **eBook** | **VERIFIED** | `Ebook`, `EbookChapter` | `id`, `title`, `slug`, `price` (Decimal), `fileKey`, `active`, `featured`, `chapters` (`EbookChapter[]`). |
| **Course** | **VERIFIED** | `Course`, `CourseLesson`, `LessonProgress` | `id`, `title`, `slug`, `price` (Decimal), `thumbnail`, `active`, `lessons` (`CourseLesson[]`), progress tracking in `LessonProgress`. |
| **Order** | **MISSING** (Combined) | Handled by `Purchase` | There is no separate `Order` table. Each checkout creates a row in `Purchase` with status `PENDING`, transitioning to `PAID`. |
| **OrderItem** | **MISSING** | N/A (Direct 1:1) | Purchases are 1:1 single-item transactions (`productId` + `productType` directly on `Purchase`). There is no multi-item cart system. |
| **Payment** | **MISSING** (Embedded) | Embedded in `Purchase` | Payment identifiers (`stripePaymentId`, `stripeSessionId`) and `paymentStatus` are columns inside `Purchase`. |
| **Purchase / Library**| **VERIFIED** | `Purchase` | `id`, `userId`, `productId`, `productType`, `originalPrice`, `discountAmount`, `finalPrice`, `couponCode`, `stripePaymentId` (unique), `stripeSessionId`, `paymentStatus` (`PENDING`/`PAID`/`FAILED`/`REFUNDED`), `createdAt`, `refundedAt`. |
| **Coupon** | **VERIFIED** | `Coupon`, `CouponUsage` | `id`, `code` (unique), `discountType` (`PERCENTAGE`/`FIXED`), `discountValue`, `expiresAt`, `usageLimit`, `usageCount`, `active`, `minOrderValue`. |
| **Referral** | **VERIFIED** | `Referral` | `id`, `referrerId`, `referredUserId` (unique), `purchaseId` (unique), `rewardAmount`, `status` (`PENDING`/`REWARDED`/`REVERSED`/`INELIGIBLE`), `rewardedAt`, `reversedAt`. |
| **ReferralReward** | **MISSING** (Unified) | Unified in `Referral` & `EarningsLedger` | The reward amount and status live directly on `Referral`, with transaction history in `EarningsLedger`. |
| **EarningsLedger** | **VERIFIED** | `EarningsLedger` | `id`, `userId`, `type` (`CREDIT`/`DEBIT`/`DEBIT_REVERSAL`/`CREDIT_REVERSAL`), `amount` (Decimal), `description`, `referenceId`, `createdAt`. |
| **Notification** | **VERIFIED** | `Notification` | `id`, `userId`, `title`, `message`, `type` (`PURCHASE`/`REFERRAL`/`WITHDRAWAL`/`ANNOUNCEMENT`/`SYSTEM`), `isRead`. |

### Additional Existing Models
- `Category`: Categories for grouping eBooks and courses with optional referral amount overrides.
- `Withdrawal`: Payout requests via UPI with status tracking (`PENDING`/`APPROVED`/`REJECTED`/`PROCESSING`/`COMPLETED`).
- `PlatformSetting`: Key-value configuration store for platform variables (e.g. commission percentages).
- `ReferralEligibility`: Product-specific referral overrides.
- `AuditLog`: Action tracking for compliance and administrator activity.

---

## 4. Existing Checkout & Payment Implementation

### A. Razorpay Backend Order Creation
- **File:** `app/api/checkout/razorpay/create-order/route.ts`
- **Audit Status:** **VERIFIED (With Gaps)**
- **How it works:**
  1. Authenticates user session via `auth()`.
  2. Resolves product details **authoritatively** from database (`prisma.ebook` or `prisma.course`) or fallback catalog. Ignores client-supplied prices.
  3. Validates coupon codes server-side against `prisma.coupon`.
  4. Calculates `finalPrice` and converts to paise (`Math.round(finalPrice * 100)`).
  5. If `finalPrice === 0`, marks order free and assigns library access.
  6. Calls `razorpay.orders.create({ amount, currency: "INR", receipt, notes })`.
  7. Inserts a `Purchase` record in PostgreSQL with `paymentStatus = "PENDING"` and `stripePaymentId = razorpayOrder.id`.
  8. Returns `{ orderId, amount, currency: "INR", key }` to client.

### B. Client-Side Modal Checkout
- **Files:** `lib/razorpay-client.ts`, `app/(public)/ebooks/[slug]/page.tsx`, `app/(public)/courses/[slug]/page.tsx`
- **Audit Status:** **VERIFIED**
- **How it works:**
  1. Dynamically injects `https://checkout.razorpay.com/v1/checkout.js` via `loadRazorpayScript()`.
  2. Calls `/api/checkout/razorpay/create-order` to receive order details.
  3. Initializes `new (window as any).Razorpay(options)` with brand theme (`#059669`), user prefill details, and order ID.
  4. Upon successful payment in popup, the `handler` callback posts `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` to `/api/checkout/razorpay/verify`.

### C. Client Verification Callback Endpoint
- **File:** `app/api/checkout/razorpay/verify/route.ts`
- **Audit Status:** **VERIFIED (With Gaps)**
- **How it works:**
  1. Requires valid user session.
  2. Validates HMAC SHA-256 signature using `RAZORPAY_KEY_SECRET` and **`crypto.timingSafeEqual`**.
  3. Updates `Purchase` record from `PENDING` to `PAID`.
  4. Invokes `processReferralReward(...)` to calculate and credit referral commission.
  5. Dispatches in-app `Notification` of type `PURCHASE`.
  6. Returns redirect URL to `/dashboard/library`.

### D. Critical Gaps in Existing Payment Flow
1. **MISSING Webhook Route:** There is **NO** `app/api/webhooks/razorpay/route.ts`. If the user closes the browser tab, loses battery, or network drops between gateway completion and the client callback, the payment is captured by Razorpay, but TradeGin never marks the purchase as `PAID`.
2. **Missing Webhook Signature Validation:** No verification routine exists for `x-razorpay-signature` on incoming webhooks.
3. **Database Field Misalignment:** Razorpay order ID and payment ID are being saved to `stripeSessionId` and `stripePaymentId` because explicit `razorpayOrderId` and `razorpayPaymentId` columns are not yet in `prisma/schema.prisma`.

---

## 5. Library & Digital Content Entitlement Flow

| Content Type | Access Mechanism | Audit Status | Details |
| :--- | :--- | :--- | :--- |
| **Library List** | `/api/user/library` (GET) | **VERIFIED** | Queries `prisma.purchase.findMany({ where: { userId, paymentStatus: "PAID" } })` to compile owned eBooks and courses. |
| **eBook Access** | `/dashboard/library/ebook/[id]` | **VERIFIED** | Checks user entitlement against `/api/user/library`. Wrapped in `ContentProtectionShield` to block screenshots, copying, and printing. |
| **Course Access** | `/dashboard/courses/[id]` | **VERIFIED** | Checks user enrollment against `/api/user/library`. Features modular lesson player with `ContentProtectionShield`. |
| **Direct Download Links** | External PDF/MP4 downloads | **VERIFIED (Removed by Design)** | Direct raw file downloads are intentionally disabled to keep all consumption strictly in-platform. |
| **S3/R2 Signed URLs** | Presigned S3/R2 URL generation | **MISSING** | S3 presigner package is in `package.json`, but currently all reading material and video modules render through native React readers and embedded players. |

---

## 6. Referral Reward Flow

Inspected `lib/services.ts` and `app/api/auth/register/route.ts`.

| Step | Implementation | Audit Status | Details |
| :--- | :--- | :--- | :--- |
| **1. Attribution** | At user registration | **VERIFIED** | When a new user submits a `referralCode`, `User.referredById` is set to the referrer's `id`, and a `Referral` record is created with `status = PENDING`. |
| **2. Qualifying Products** | In `processReferralReward` | **VERIFIED** | Checks `settings.eligibleTypes.includes(productType)`. Defaults to both `EBOOK` and `COURSE`. Ignores 0-rupee/free purchases. |
| **3. Reward Timing** | On payment confirmation | **VERIFIED** | Called during payment verification (`/api/checkout/razorpay/verify`). |
| **4. Duplicate Prevention** | One-time reward constraint | **VERIFIED** | Checks `if (existingReferral?.status === ReferralStatus.REWARDED) return;`. Only the referred user's *first* eligible purchase awards commission. Self-referrals (`buyer.referredById === buyerId`) are blocked. |
| **5. Ledger Crediting** | `creditEarnings()` | **VERIFIED** | Writes to `EarningsLedger` with `type = CREDIT` and positive `amount`. Available balance is calculated dynamically via `_sum`. |
| **6. Database Transactions**| Atomic operations | **NEEDS IMPROVEMENT** | `processReferralReward` runs independent Prisma operations rather than wrapping the `referral.update`, `earningsLedger.create`, and `notification.create` inside a single `prisma.$transaction`. |
| **7. Refund Reversal** | `reverseReferralReward()` | **VERIFIED (Not Wired)** | Function exists in `lib/services.ts` using `prisma.$transaction` and `type = CREDIT_REVERSAL`. However, it is not wired to any Razorpay refund webhook. |

---

## 7. Environment Configuration

### Referenced Variables in Codebase (Names Only — No Values Exposed)

#### Database & Authentication
- `DATABASE_URL`
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `AUTH_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

#### Payment Gateways
- `RAZORPAY_KEY_ID` (Referenced in `lib/razorpay.ts`, `create-order`)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` (Referenced in `lib/razorpay.ts`, `create-order`)
- `RAZORPAY_KEY_SECRET` (Referenced in `lib/razorpay.ts`, `verify`)
- `RAZORPAY_WEBHOOK_SECRET` — **MISSING** (Not referenced in code or `.env.example`)
- `STRIPE_SECRET_KEY`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `STRIPE_WEBHOOK_SECRET`

#### Storage & Cloud Services (Configured in `.env.example`)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_ENDPOINT`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`

#### Application & Environment
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_APP_NAME`
- `NODE_ENV`

---

## 8. Existing Tests & Deployment Constraints

1. **Test Infrastructure:**
   - **MISSING:** There is currently no automated test runner configured in `package.json` (no `jest`, `vitest`, `cypress`, or `playwright`).
   - Testing is currently performed via manual browser flows and synthetic API calls.

2. **Database Migrations:**
   - **MISSING:** The `prisma/migrations/` directory does not exist. Schema changes are currently synced via `prisma db push` or direct client generation.
   - For production stability, a formal migration workflow (`prisma migrate dev`) should be adopted before introducing new columns.

3. **Webhook & API Route Constraints:**
   - Next.js Turbopack App Router route handlers run in Node.js runtime by default unless configured with `runtime = "edge"`.
   - Razorpay signature verification relies on Node's native `crypto` module (`crypto.createHmac`, `crypto.timingSafeEqual`).
   - Webhook endpoints must read raw body (`await req.text()`) to compute HMAC signatures without JSON parser alterations.

---

## 9. Comprehensive Gap Analysis

| Category | Finding | Severity | Status |
| :--- | :--- | :--- | :--- |
| **Webhooks** | Missing Razorpay Webhook Handler (`/api/webhooks/razorpay/route.ts`) | **HIGH** | **MISSING** |
| **Webhooks** | Missing `RAZORPAY_WEBHOOK_SECRET` configuration | **HIGH** | **MISSING** |
| **Database** | Missing dedicated `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature` columns in `Purchase` schema | **MEDIUM** | **MISSING** |
| **Idempotency** | No transactional guard preventing race conditions between the client verify route and webhook handler processing the same order | **HIGH** | **NEEDS ATTENTION** |
| **Referrals** | `processReferralReward` operations are not wrapped in `prisma.$transaction` | **MEDIUM** | **NEEDS ATTENTION** |
| **Refunds** | `reverseReferralReward` is not triggered by any webhook event (e.g. `refund.processed`) | **MEDIUM** | **MISSING** |
| **Testing** | Zero automated tests for checkout creation, signature verification, and webhook handling | **MEDIUM** | **MISSING** |

---

## 10. Recommended Minimal Implementation Plan

To bring the Razorpay integration to 100% production readiness without refactoring or breaking existing functionality, execute the following minimal steps:

### Phase 1: Webhook Infrastructure (Priority 1)
1. **Create Webhook Handler:** Add `app/api/webhooks/razorpay/route.ts`.
2. **Signature Verification:** Implement HMAC SHA-256 verification of the `x-razorpay-signature` header against `RAZORPAY_WEBHOOK_SECRET` using raw request text.
3. **Handle Events:**
   - `order.paid` / `payment.captured`: Idempotently mark purchase `PAID`, attribute referral commission, send notification.
   - `refund.processed`: Mark purchase `REFUNDED`, invoke `reverseReferralReward(purchaseId)`.
4. **Environment Variables:** Add `RAZORPAY_WEBHOOK_SECRET` to `.env.example` and documentation.

### Phase 2: Schema Cleanliness & Transaction Safety (Priority 2)
1. **Add Dedicated Fields to `Purchase` Model:**
   ```prisma
   razorpayOrderId   String?  @unique
   razorpayPaymentId String?  @unique
   razorpaySignature String?
   ```
2. **Wrap Referral Distribution in Transaction:**
   Update `processReferralReward` in `lib/services.ts` to execute inside `prisma.$transaction` to guarantee atomicity between referral status and ledger entries.

### Phase 3: Webhook & Client Idempotency Synchronization (Priority 3)
1. Ensure both `/api/checkout/razorpay/verify` and `/api/webhooks/razorpay` check `if (purchase.paymentStatus === "PAID")` before granting rewards or creating duplicate notifications.
2. Ensure whichever hits first atomically completes the transaction.

---

## 11. Files That Will Need Changes

| File Path | Action | Description of Change |
| :--- | :--- | :--- |
| `app/api/webhooks/razorpay/route.ts` | **CREATE** | New webhook endpoint to handle `payment.captured`, `order.paid`, and `refund.processed`. |
| `.env.example` | **MODIFY** | Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, and `RAZORPAY_WEBHOOK_SECRET`. |
| `lib/services.ts` | **MODIFY** | Wrap `processReferralReward` in `prisma.$transaction` for atomic ledger crediting. |
| `prisma/schema.prisma` | **MODIFY (Optional but Recommended)** | Add dedicated `razorpayOrderId` and `razorpayPaymentId` fields to `Purchase` model. |
| `app/api/checkout/razorpay/create-order/route.ts` | **MODIFY** | Save to `razorpayOrderId` once schema is updated. |
| `app/api/checkout/razorpay/verify/route.ts` | **MODIFY** | Save to `razorpayPaymentId` and `razorpaySignature` once schema is updated. |

---

## 12. Tests Required Before Production

| Test Case | Scenario | Expected Result |
| :--- | :--- | :--- |
| **T1: Price Manipulation Resistance** | Attacker sends `productPrice: 1` in `/api/checkout/razorpay/create-order` | Server rejects or overrides with database catalog price (₹499+). |
| **T2: Unauthenticated Checkout** | Request sent without NextAuth cookie | `401 Unauthorized` returned. No order created. |
| **T3: Invalid Signature Rejection** | Attacker posts tampered `razorpay_signature` to `/api/checkout/razorpay/verify` | `400 Bad Request: Cryptographic signature mismatch`. Purchase remains `PENDING`. |
| **T4: Webhook Signature Verification** | Post to `/api/webhooks/razorpay` with invalid `x-razorpay-signature` | `400 Bad Request`. Webhook rejected. |
| **T5: Abandoned Client Flow Recovery** | User pays in Razorpay modal but closes tab before client verify runs | Webhook catches `order.paid`, marks purchase `PAID`, credits referral, sends notification. |
| **T6: Webhook / Client Race Condition** | Webhook and client verify callback arrive simultaneously | Idempotent check ensures exactly one `PAID` update and exactly one referral reward credit. |
| **T7: Self-Referral Prevention** | User registers using their own referral code | Reward generation is rejected; no ledger credit created. |
| **T8: Repeat Purchase Commission Guard**| User who already made a purchase buys a second course | Referral commission is awarded only once (first purchase only). |
| **T9: Refund Commission Clawback** | Razorpay issues refund (`refund.processed`) | Purchase marked `REFUNDED`, referrer ledger debited with `CREDIT_REVERSAL`. |
