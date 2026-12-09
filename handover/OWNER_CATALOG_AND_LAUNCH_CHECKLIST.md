# TradeGin V2 — Owner Catalog Content, UAT & Production Launch Checklist

**Target Launch Deadline:** 10 December 2026, 6:00 PM IST  
**Staging Environment:** https://staging--tradegin.netlify.app (`staging` branch / Neon host `ep-wandering-wildflower-az92prx9`)  
**Production Environment:** https://tradegin.netlify.app (`master` branch / Neon host `ep-wispy-mouse-aoy7hklb` — **untouched**)

---

## 1. Immediate Owner Actions on Staging (Admin Promoted)

1. **Refresh Admin Session:**
   - Because `omkarshihare942@gmail.com` (`id: cmxg46nn00001l309n99o3bmy`) was promoted from `USER` to `ADMIN` after your previous login, please **Sign Out** and **Sign In** again at:
     - https://staging--tradegin.netlify.app/login
   - Verify you land on `/admin` and can open `/admin/ebooks`, `/admin/courses`, `/admin/categories`, `/admin/orders`, `/admin/referrals`, `/admin/withdrawals`, and `/admin/settings`.

2. **Complete One Live Razorpay TEST Checkout on Staging:**
   - One clearly marked disposable test product is published on **Staging only**:
     - Title: `[TEST] Price Action Starter Kit (₹10)`
     - URL: https://staging--tradegin.netlify.app/ebooks/test-price-action-10
   - Sign in as a regular `USER` (or use `mkarshihare942@gmail.com` or test checkout flow), click Buy Now (`₹10`), complete Razorpay **TEST** mode payment (e.g., Razorpay test UPI `success@razorpay` or test card), and confirm:
     - Redirect/unlock into `/dashboard/library`
     - Chapter 1 readable in Web Reader (`/dashboard/library/ebook/...`)
     - Order status shows `PAID` in `/admin/orders` and `/dashboard/orders`
   - Once TEST verification is complete, **unpublish or delete** `[TEST] Price Action Starter Kit (₹10)` and `Test Staging Category` before production go-live.

---

## 2. Real Commercial Catalog Content Needed Before Production Launch

Neither Staging nor Production currently has commercial products published (Production has `0` Categories, `0` eBooks, `0` Courses, `0` Strategies, `0` Articles, `0` Coupons).

Prepare and enter the following in `/admin` (no developer assistance required):

### A. Categories (`/admin/categories`)
For each category:
- Name (e.g., `Options Trading`, `Price Action`, `Technical Analysis`, `Trading Psychology`)
- Short description
- Product type (`EBOOK`, `COURSE`, or general)
- Active toggle (`true`)
- Optional category-specific referral reward override (`₹`)

### B. eBooks (`/admin/ebooks`) — Phase 1 Web Reader Format
For each eBook:
- Title & category
- Price (`INR`, positive integer/decimal)
- Short description (1–2 sentences for cards) & detailed description
- Cover image URL (if using external/hosted cover image)
- "What You Will Learn" bullet points
- Full chapter list (`title`, `order`, and structured text/markdown `content` for the protected Web Reader)
- Featured flag (`true`/`false`) & Active (`Published`) toggle

### C. Courses (`/admin/courses`) — Video Masterclasses
For each course:
- Title & category
- Price (`INR`)
- Short description & detailed description
- Thumbnail image URL & optional preview video URL
- Total duration display & featured/active toggles
- Ordered Lessons (`title`, `lessonOrder`, `duration`, `isFree` preview toggle, protected `videoUrl` — YouTube unlisted / Vimeo private embed — and optional written notes `content`)

### D. Optional Content & Promotions
- **Free Strategies (`/admin/strategies`):** Trading setup title, summary, rules/content, published status.
- **Blog / Educational Articles (`/admin/articles`):** Title, excerpt, article body, SEO metadata, published status.
- **Launch Coupons (`/admin/coupons`):** Promo code (e.g., launch discount), `PERCENTAGE` or `FIXED`, usage limit, per-user limit (`1`), expiry date.
- **Platform Settings (`/admin/settings`):**
  - Update `support_email` and `support_phone` (currently blank defaults).
  - Verify `business_info`, referral reward defaults (`10%`, ₹100 eBook / ₹200 Course), and **keep `withdrawals_enabled = false`** until manual payout operations and KYC/TDS compliance are approved.

---

## 3. Production Go-Live & Rollback Prerequisites (Approval Gates)

Before merging `staging -> master` (`https://tradegin.netlify.app`):
1. **Production DB Backup Snapshot:** Run `tsx scripts/backup-database-snapshot.ts --env=.env.production.local` and verify snapshot checksum/counts.
2. **Database Schema Parity:** Verified `6/6` Prisma migrations already applied identically on Production (`ep-wispy-mouse-aoy7hklb`) — zero destructive schema migration needed during release.
3. **Production Deployment (`master`):** Only with explicit authorization:
   - `git checkout master && git merge --no-ff staging && git push origin master`
4. **Production Owner ADMIN Setup:** Register `omkarshihare942@gmail.com` on https://tradegin.netlify.app/signup, confirm registration, and explicitly authorize running:
   - `ADMIN_EMAIL="omkarshihare942@gmail.com" tsx scripts/bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute`
5. **External Configuration Check:**
   - **Resend Email (`RESEND_API_KEY`):** Configure API key + verified sender domain in Netlify before enabling customer self-service password reset emails (otherwise `/api/auth/forgot-password` fails closed with `503`).
6. **Instant Rollback Readiness:**
   - Prior production Netlify deploy `6ae740d456127a90fa53a29b` (`b6c75f8`) remains intact for immediate one-click Netlify rollback without schema downgrade conflicts.
