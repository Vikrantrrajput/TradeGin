# TradeGin V1 to V2 — Entity Migration & Data Reference Mapping

## Entity Mapping Matrix

| Legacy V1 (JSON Prototype) | Modern V2 (PostgreSQL + Prisma) | Architectural Improvements |
| :--- | :--- | :--- |
| `users.json` | `User` table | Added bcrypt hashing, strict enum roles, indexed referral codes, foreign key associations |
| `ebooks.json` & `courses.json` | `Product` + `CourseLesson` | Unified polymorphic product model, SEO slugs, category normalization, lesson hierarchy |
| `orders.json` (scalar status) | `Purchase` table | Complete lifecycle states (`PENDING`, `COMPLETED`, `REFUNDED`), dual-gateway order tracking |
| `referrals.json` (untracked) | `ReferralReward` & `EarningsLedger` | Double-entry auditable ledger, immutable transaction logs, prevention of duplicate commissions |
| `withdrawals.json` | `WithdrawalRequest` table | Atomic balance locking, admin review audit logs, UPI format validation |
| `coupons.json` | `Coupon` & `CouponUsage` | Expiry timestamps, minimum order values, percentage & fixed caps |
| N/A | `Notification` | Real-time event broadcasts and user-specific transactional notifications |
| N/A | `PlatformSetting` | Admin-configurable referral rewards and platform commission thresholds |
