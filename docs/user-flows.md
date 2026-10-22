# TradeGin V2 — Comprehensive User Flows & Interaction Lifecycles

## 1. Flow A: User Discovery, Checkout & Product Unlocking
1. **Discovery**:
   - Visitor navigates to `/ebooks` or `/courses` or a category portal `/categories/technical-analysis`.
   - Views structured metadata, curriculum preview, and verified instructor details.
2. **Checkout Initiation**:
   - User clicks "Enroll Now" or "Get eBook".
   - If not authenticated, redirected to `/signup?redirect=/checkout...` with any active referral query preserved.
   - Client calls `/api/checkout/razorpay/create-order` with coupon code (if applied).
   - Server validates coupon, recalculates net payable amount from DB (never trusting frontend price), and generates Razorpay Order ID.
3. **Payment Execution & Webhook Fulfillment**:
   - Razorpay Checkout modal appears in INR.
   - User completes payment via UPI / NetBanking / Cards.
   - Two parallel paths guarantee fulfillment:
     - **Path 1**: Client POSTs signature to `/api/checkout/razorpay/verify`.
     - **Path 2**: Razorpay server transmits `order.paid` event to `/api/webhooks/razorpay`.
   - The fulfillment engine uses atomic state transition (`PENDING` -> `COMPLETED`) ensuring zero double-unlocks.
4. **Library Unlocking**:
   - The product is immediately added to the user's Library (`/dashboard/library`).
   - eBook PDF viewer and Course lesson stream become accessible.

---

## 2. Flow B: Referral Attribution & Payout Lifecycle
1. User A generates their unique referral link: `https://tradegin.com/signup?ref=TRADEX10`.
2. User B clicks the link; client sets attribution cookie / stores referral code.
3. User B registers. Database records `referredById = User A.id`.
4. User B purchases an eligible product.
5. System checks eligibility rules:
   - Self-referrals strictly blocked (`User A.id != User B.id`).
   - One-time referral reward enforcement per referred user.
6. Server creates a `ReferralReward` transaction and credits User A's `EarningsLedger`.
7. User A receives an instant notification: *"You earned ₹200 referral reward!"*.

---

## 3. Flow C: UPI Withdrawal Request & Admin Approval
1. User navigates to `/dashboard/withdrawals`.
2. Views real-time audited balance derived from `EarningsLedger`.
3. Submits withdrawal request with valid UPI ID (e.g., `trader@okhdfcbank`).
4. System verifies requested amount <= available balance.
5. Pending withdrawal debit is logged; balance is locked.
6. Admin reviews pending requests in `/admin/withdrawals`.
7. Admin approves and triggers UPI disbursement, updating status to `COMPLETED`.
