import { z } from "zod";
import { Decimal } from "@prisma/client/runtime/library";

// Auth schemas
export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  referralCode: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  image: z.string().url().optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).optional(),
});

// Coupon schema
export const validateCouponSchema = z.object({
  code: z.string().min(1, "Coupon code is required"),
  price: z.number().positive("Price must be positive"),
});

// Checkout
export const createCheckoutSchema = z.object({
  productId: z.string().cuid(),
  productType: z.enum(["EBOOK", "COURSE"]),
  couponCode: z.string().optional(),
});

// Withdrawal
export const withdrawalSchema = z.object({
  amount: z
    .number()
    .finite("Amount must be a valid number")
    .positive("Amount must be positive")
    .max(100000, "Maximum single withdrawal request is ₹1,00,000")
    .refine(
      (val) => {
        try {
          return new Decimal(String(val)).decimalPlaces() <= 2;
        } catch {
          return false;
        }
      },
      {
        message: "Amount supports at most 2 decimal places",
      }
    ),
  upiId: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/,
      "Invalid UPI ID format (e.g., name@okhdfcbank)"
    ),
});

// Admin: Ebook
export const ebookSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  shortDescription: z.string().min(10).max(500),
  description: z.string().min(20),
  price: z.number().positive("Price must be positive"),
  coverImage: z.string().url().optional().nullable(),
  fileKey: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  whatYouWillLearn: z.array(z.string()).default([]),
  metaTitle: z.string().max(70).optional().nullable(),
  metaDescription: z.string().max(160).optional().nullable(),
});

// Admin: Course
export const courseSchema = z.object({
  title: z.string().min(3).max(200),
  shortDescription: z.string().min(10).max(500),
  description: z.string().min(20),
  price: z.number().positive(),
  thumbnail: z.string().url().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  metaTitle: z.string().max(70).optional().nullable(),
  metaDescription: z.string().max(160).optional().nullable(),
});

// Admin: Lesson
export const lessonSchema = z.object({
  title: z.string().min(3).max(200),
  content: z.string().optional().nullable(),
  videoUrl: z.string().url().optional().nullable(),
  lessonOrder: z.number().int().positive(),
  duration: z.string().optional().nullable(),
  isFree: z.boolean().default(false),
});

// Admin: Category
export const categorySchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional().nullable(),
  type: z.enum(["EBOOK", "COURSE"]).optional().nullable(),
  active: z.boolean().default(true),
  referralAmount: z.number().positive().optional().nullable(),
});

// Admin: Coupon
export const couponSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(20)
    .toUpperCase()
    .regex(/^[A-Z0-9]+$/, "Code must be alphanumeric uppercase"),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().positive(),
  expiresAt: z.string().optional().nullable(),
  usageLimit: z.number().int().positive().default(100),
  active: z.boolean().default(true),
  minOrderValue: z.number().positive().optional().nullable(),
});

// Admin: Notification broadcast
export const broadcastSchema = z.object({
  title: z.string().min(3).max(200),
  message: z.string().min(5),
  userId: z.string().optional().nullable(), // null = broadcast
  type: z
    .enum(["PURCHASE", "REFERRAL", "WITHDRAWAL", "ANNOUNCEMENT", "SYSTEM"])
    .default("ANNOUNCEMENT"),
});

// Admin: Withdrawal status update
export const updateWithdrawalSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "PROCESSING", "COMPLETED"]),
  adminNotes: z.string().optional(),
});

// Admin: Settings
export const settingsSchema = z.object({
  referralRewardAmount: z.number().nonnegative().optional(),
  ebookReferralAmount: z.number().nonnegative().optional(),
  strategyReferralAmount: z.number().nonnegative().nullable().optional(),
  courseReferralAmount: z.number().nonnegative().optional(),
  minWithdrawalAmount: z.number().nonnegative().optional(),
  referralEligibleTypes: z.array(z.enum(["EBOOK", "STRATEGY", "COURSE"])).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type EbookInput = z.infer<typeof ebookSchema>;
export type CourseInput = z.infer<typeof courseSchema>;
export type LessonInput = z.infer<typeof lessonSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type CouponInput = z.infer<typeof couponSchema>;
export type WithdrawalInput = z.infer<typeof withdrawalSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
