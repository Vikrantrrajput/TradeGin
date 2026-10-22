# TradeGin V2 — System Architecture & Engineering Blueprint

## 1. High-Level Architecture Overview
TradeGin V2 is built as a high-performance, modular full-stack application leveraging the Next.js App Router (React 19 / Next.js 16), TypeScript, Tailwind CSS, Prisma ORM, and PostgreSQL.

```
┌─────────────────────────────────────────────────────────────────┐
│                      Next.js App Router                         │
├─────────────────┬────────────────────────────┬──────────────────┤
│  Public SEO Web │  Protected User Dashboard  │  Admin Control   │
│  - Catalog      │  - My Library              │  - Catalog Ops   │
│  - Landing Page │  - Referrals & UPI Wallet  │  - User/Orders   │
│  - Blog/Guides  │  - Notifications & Profile │  - Withdrawals   │
└────────┬────────┴────────────┬───────────────┴────────┬─────────┘
         │                     │                        │
         ▼                     ▼                        ▼
┌─────────────────────────────────────────────────────────────────┐
│                 NextAuth.js v4 (JWT Session)                    │
│      Role-Based Access Control (USER, INSTRUCTOR, ADMIN)       │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│              Domain Services & Business Engine                  │
│  - Payment Fulfillment (Razorpay & Stripe Webhooks)             │
│  - Referral Commission & Ledger Engine                          │
│  - Atomic UPI Withdrawal Pipeline                               │
│  - Coupon & Discount Validation Engine                          │
└──────────────┬───────────────────────────────┬──────────────────┘
               │                               │
               ▼                               ▼
┌──────────────────────────────┐ ┌────────────────────────────────┐
│   PostgreSQL + Prisma ORM    │ │ Storage / Local Dev Store      │
│   (ACID Database Layer)      │ │ (Resilient Fallback Storage)   │
└──────────────────────────────┘ └────────────────────────────────┘
```

---

## 2. Tiered System Components
1. **Presentation & Server Components**:
   - High-SEO pages (`/`, `/ebooks`, `/courses`, `/categories/[slug]`, `/blog`) rendered using Next.js Server Components for maximum TTFB and automated static optimization.
   - Interactive UI elements (Course Player, Checkout Modal, Copy Referral Link) utilizing optimized Client Components.
2. **Authentication & Authorization**:
   - NextAuth.js credentials provider with bcrypt password verification (12 rounds).
   - Session strategy based on encrypted JWTs carrying user ID, role, and referral code.
   - Edge-compatible `middleware.ts` guarding `/admin/*` and `/dashboard/*`.
3. **Data Access & Storage**:
   - Production relational database: PostgreSQL connected through Prisma Client with connection pooling.
   - Fault-tolerant fallback: Local JSON developer store ensuring zero downtime in offline/local environments.
4. **Payment Gateway Integration**:
   - Razorpay & Stripe dual-gateway support.
   - Secure server-side signature validation (HMAC-SHA256 with constant-time equality).
   - Webhook idempotency and distributed lock semantics.
