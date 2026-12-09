# TradeGin V2 — Owner Catalog Content, UAT & Production Launch Checklist

**Staging Environment:** https://staging--tradegin.netlify.app (`staging` @ `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d` / Neon `ep-wandering-wildflower-az92prx9`, `withdrawals_enabled="true"`)  
**Live Production Environment:** https://tradegin.netlify.app (`master` @ `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d`, Netlify `6b199d35dbfa5a30054d749a` / Neon `ep-wispy-mouse-aoy7hklb`)

---

## 1. Immediate Owner Actions on Production (`https://tradegin.netlify.app`)

1. **Register Your Production ADMIN Email:**
   - `omkarshihare942@gmail.com` does not yet exist in the production database (`ep-wispy-mouse-aoy7hklb`).
   - Sign up cleanly at https://tradegin.netlify.app/signup using **exact email `omkarshihare942@gmail.com`** (never `mkarshihare942@gmail.com`).
   - Confirm registration so your operator runs `bootstrap-admin.ts --env=.env.production.local --promote-existing --confirm-email=omkarshihare942@gmail.com --execute`.
   - Sign out and sign back in at https://tradegin.netlify.app/login to verify `/admin` loads cleanly while existing non-financial users (`testuser@gmail.com`, `tasktrader11@gmail.com`) remain intact.
2. **Verify Razorpay LIVE Configuration & 1 Controlled LIVE Transaction:**
   - Confirm in Netlify UI & Razorpay LIVE Dashboard that `RAZORPAY_KEY_ID` & `NEXT_PUBLIC_RAZORPAY_KEY_ID` use your **`rzp_live_...`** key and webhook `https://tradegin.netlify.app/api/webhooks/razorpay` subscribes to `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, and `payment.dispute.*` (`created`, `lost`, `won`, `closed`).
   - After publishing your first commercial item, complete 1 controlled low-value LIVE purchase and verify `PAID` order + library unlock before public launch.
3. **Activate Manual Withdrawals After Verification (`/admin/settings`):**
   - Once ADMIN login, `/admin/settings` support info (`support_email`, `support_phone`), and withdrawal operations readiness are confirmed, toggle **Withdrawals Enabled = ON** in `/admin/settings` (or leave OFF anytime as an emergency kill switch). Remember all transfers are **manual UPI payouts** after bank confirmation — never mark `COMPLETED` without a real verified bank UTR, and keep a 2nd trusted ADMIN planned if post-approval `Reconcile & Release` is ever needed.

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
  - Update `support_email`, `support_phone`, and verify `business_info` and referral defaults (`10%`, ₹100 eBook / ₹1000 default course, ₹500 minimum payout). Also verify hardcoded legal details (`support@tradegin.in` on `/refund-policy` and `Hyderabad, Telangana` jurisdiction on `/terms`).

---

## 3. Rollback & Deferred Items

1. **Pre-Release Production Backup:** Snapshot `backups/production-pre-reset-2026-12-09T18-20-17-791Z.json` (SHA-256 `b48ca624330d78da69b2fe66817319c8d1aa2d5649ea46dcd1fb0f1d434d817f`, `restoreVerified: true`) recorded before release.
2. **Database Schema Parity:** Verified `6/6` Prisma migrations already applied cleanly on Production (`ep-wispy-mouse-aoy7hklb`) — zero schema changes in release `1f32625ac230ff8c0953fe2b52f3127eb3efcd3d`.
3. **Instant Rollback Readiness:** Prior production Netlify deploy `6ae740d456127a90fa53a29b` (`b6c75f8`) can be re-published in 1 click without database migration conflicts. Never delete financial or audit records on rollback.
4. **Deferred Features:** Public forgot-password email recovery (Resend) is deferred; authenticated password change works via `/dashboard/profile`. Cloud object PDF/video file uploads are deferred to Phase 2 (Web Reader & external unlisted/private video embed URLs active in Phase 1).
