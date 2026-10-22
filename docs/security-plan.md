# TradeGin V2 — Security, Data Protection & Risk Mitigation Plan

## 1. Threat Modeling & Defense Vectors

### A. Financial Integrity & Price Tampering
- **Risk**: Client-side modification of product price or coupon discounts in payload.
- **Mitigation**: Price is computed exclusively on the server from the product database record. Razorpay orders are generated with server-validated amounts.

### B. Payment Webhook Spoofing & Replay Attacks
- **Risk**: Malicious third-party sending fake `order.paid` webhooks.
- **Mitigation**: Constant-time HMAC-SHA256 signature verification using `crypto.timingSafeEqual`. Webhook event IDs and order IDs are idempotency-checked.

### C. Digital Asset Piracy & Unauthorized Access
- **Risk**: Direct URL leaking of eBook PDFs or course videos.
- **Mitigation**: Content is stored behind authenticated server handlers (`/api/user/library`). Only sessions with verified `Purchase` records in `COMPLETED` state can stream or download assets.

### D. Referral Fraud & Double-Spend
- **Risk**: Users creating fake accounts to refer themselves; race-condition double withdrawals.
- **Mitigation**: Self-referral prevention checks (`user.id !== referrer.id`); atomic database transactions on ledger debits.

### E. Admin Privilege Escalation
- **Risk**: Standard users attempting to access `/admin/*` or `/api/admin/*`.
- **Mitigation**: Next.js Edge Middleware checks `session.user.role === 'ADMIN'`. Server route handlers independently re-verify session and role before executing any CRUD operations.
