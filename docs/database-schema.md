# TradeGin V2 — Relational Database Schema & Entity Specifications

## 1. Schema Philosophy
The V2 data model is normalized to Third Normal Form (3NF), ensuring referential integrity, cascading rules, and index optimization for fast queries across orders, library unlocks, and financial ledgers.

---

## 2. Core Entities & Relationships

### `User`
- `id`: String (UUID / CUID, Primary Key)
- `email`: String (Unique, Indexed)
- `name`: String
- `password`: String (Hashed via bcrypt)
- `role`: Enum (`USER`, `INSTRUCTOR`, `ADMIN`)
- `referralCode`: String (Unique, Indexed)
- `referredById`: String (Nullable, Foreign Key to `User.id`)
- `createdAt`, `updatedAt`: DateTime

### `Product` (Parent Entity for eBooks & Courses)
- `id`: String (Primary Key)
- `title`: String
- `slug`: String (Unique, Indexed)
- `description`: Text
- `price`: Int (Stored in Paise / Cents)
- `discountPrice`: Int (Nullable)
- `type`: Enum (`EBOOK`, `COURSE`)
- `coverImage`: String
- `category`: String (Indexed)
- `featured`: Boolean
- `published`: Boolean
- `referralReward`: Int (Configurable payout in Paise)
- `referralEligible`: Boolean (Default: `true`)

### `CourseLesson`
- `id`: String (Primary Key)
- `courseId`: String (Foreign Key to `Product.id`, Indexed)
- `title`: String
- `duration`: String
- `videoUrl`: String (Protected)
- `order`: Int
- `isFreePreview`: Boolean

### `Purchase` / `Order`
- `id`: String (Primary Key)
- `userId`: String (Foreign Key to `User.id`, Indexed)
- `productId`: String (Foreign Key to `Product.id`, Indexed)
- `amount`: Int (Actual paid amount)
- `currency`: String (Default: "INR")
- `gateway`: Enum (`RAZORPAY`, `STRIPE`)
- `orderId`: String (Gateway order ID, Unique)
- `paymentId`: String (Gateway payment ID, Nullable)
- `status`: Enum (`PENDING`, `COMPLETED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FAILED`)
- `couponId`: String (Nullable, Foreign Key)

### `ReferralReward` & `EarningsLedger`
- `id`: String (Primary Key)
- `userId`: String (Beneficiary Referrer, Foreign Key, Indexed)
- `referredUserId`: String (Buyer, Foreign Key)
- `purchaseId`: String (Foreign Key to `Purchase.id`, Unique)
- `amount`: Int (Reward amount)
- `type`: Enum (`REFERRAL_COMMISSION`, `WITHDRAWAL`, `REFUND_CLAWBACK`, `ADMIN_ADJUSTMENT`)
- `status`: Enum (`CREDITED`, `PENDING`, `CLAWED_BACK`)
- `createdAt`: DateTime

### `WithdrawalRequest`
- `id`: String (Primary Key)
- `userId`: String (Foreign Key to `User.id`, Indexed)
- `amount`: Int
- `upiId`: String
- `status`: Enum (`PENDING`, `PROCESSING`, `APPROVED`, `REJECTED`, `COMPLETED`)
- `adminNote`: String (Nullable)
- `createdAt`, `processedAt`: DateTime

### `Coupon` & `CouponUsage`
- `id`: String (Primary Key)
- `code`: String (Unique, Indexed)
- `discountType`: Enum (`PERCENTAGE`, `FIXED`)
- `discountValue`: Int
- `minOrderValue`: Int
- `usageLimit`: Int
- `usageCount`: Int
- `active`: Boolean
- `expiresAt`: DateTime (Nullable)
