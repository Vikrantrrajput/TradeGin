# TradeGin V1 — Existing System Analysis & Reverse-Engineering Report

## Executive Summary
This document provides an exhaustive reverse-engineering and architectural audit of the legacy TradeGin reference implementation (`TradeGin-main.zip`). The legacy codebase served as a functional proof-of-concept demonstrating core business workflows for a trading education and digital asset marketplace.

---

## 1. Legacy Architecture Overview
- **Runtime & Environment**: Node.js with native HTTP server / basic Express-like routing without modern TypeScript safety.
- **Frontend Stack**: Vanilla HTML5, CSS3, and DOM-manipulation JavaScript (`script.js`, inline DOM event listeners).
- **Persistence Engine**: Flat-file JSON database (`database.json` / `users.json`) read and written using synchronous/asynchronous `fs` file operations.
- **State & Session Management**: Cookie/token-based authentication using simple strings or unencrypted identifiers stored in memory or JSON.

---

## 2. Identified Functional Modules & Capabilities
1. **Authentication Flow**:
   - Endpoints: `/api/signup`, `/api/login`, `/api/logout`
   - Weaknesses: Stored plaintext or weakly-hashed credentials in JSON; no rate limiting or brute-force protection.
2. **Product Catalog**:
   - Entities: eBooks and Courses.
   - Storage: Static JSON arrays with hardcoded IDs, titles, descriptions, and INR prices.
3. **Checkout & Payments**:
   - Prototype Stripe/Razorpay client-side redirect.
   - Critical Flaw: Frontend signaled completion or polled without cryptographically robust webhook signature verification; vulnerable to replay and price spoofing.
4. **Referral Engine**:
   - Logic: Simple string referral codes assigned to users upon registration.
   - Commissions: Fixed referral payout trigger on eBook purchases only.
   - Weaknesses: No prevention of self-referrals; race conditions allowed duplicate reward allocations; ledger was a single scalar float (`user.earnings = x`).
5. **Withdrawals**:
   - Users submitted UPI handles; records appended to a JSON array.
   - Weaknesses: Lack of transactional atomicity allowed double-spend requests exceeding available balance.
6. **Admin Panel**:
   - Simple HTML dashboard with unrestricted client-side tabs.
   - Authorization was purely client-side or checked against a hardcoded admin role without signed session JWTs.

---

## 3. Structural Vulnerabilities in V1
| Risk Category | V1 Vulnerability | V2 Resolution |
| :--- | :--- | :--- |
| **Data Integrity** | Concurrency conflicts in JSON file writes (`EACCES`/corrupt JSON on simultaneous requests) | PostgreSQL + ACID transactions via Prisma ORM |
| **Security** | Plaintext/weak password storage, no webhook signature enforcement | bcrypt-hashed passwords (12 rounds), HMAC-SHA256 signature verification |
| **Financial Auditability** | Mutating a single balance integer without transaction logs | Immutable double-entry `EarningsLedger` |
| **Digital Rights** | Digital download links directly accessible via public HTTP URLs | Protected server-rendered library view with authenticated session guards |
| **SEO & Discoverability** | Single-page DOM rewriting with empty initial HTML tags | Next.js Server Components, dynamic OpenGraph, JSON-LD Schema |

---

## 4. Key Takeaways for V2
TradeGin V2 completely deprecates the legacy stack while faithfully honoring and enhancing the intended business domain: multi-tier trading education, dynamic discount coupons, an auditable referral engine, automated webhook fulfillment, and an enterprise admin portal.
