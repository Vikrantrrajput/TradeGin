/**
 * Centralized Pricing & Automatic Discount Calculation Utility
 *
 * All commercial monetary calculations operate in integer paise (1 INR = 100 paise)
 * to avoid IEEE-754 floating-point drift across UI displays, coupon previews,
 * Razorpay orders, and persisted Purchase records.
 */

export const AUTOMATIC_DISCOUNT_PERCENT = 10;

export type DiscountableProductType = "EBOOK" | "STRATEGY" | "COURSE";

export interface ProductPricingBreakdown {
  originalPriceInr: number;
  originalPricePaise: number;
  autoDiscountPercent: number;
  autoDiscountInr: number;
  autoDiscountPaise: number;
  sellingPriceInr: number;
  sellingPricePaise: number;
  hasAutomaticDiscount: boolean;
}

export interface CouponPricingBreakdown extends ProductPricingBreakdown {
  couponDiscountInr: number;
  couponDiscountPaise: number;
  totalDiscountInr: number;
  totalDiscountPaise: number;
  finalPriceInr: number;
  finalPricePaise: number;
}

export interface CouponRuleInput {
  discountType: "PERCENTAGE" | "FIXED" | string;
  discountValue: number | string;
  maxDiscountAmount?: number | string | null;
}

export function toPaise(amountInr: number): number {
  if (!Number.isFinite(amountInr) || amountInr <= 0) return 0;
  return Math.round(amountInr * 100);
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise) || paise <= 0) return 0;
  return Math.round(paise) / 100;
}

/**
 * Formats an INR amount consistently:
 * - Whole-rupee values display without decimals (e.g. ₹900, ₹9,000, ₹1,499).
 * - Fractional-paise values always display two decimal places (e.g. ₹1,349.10).
 */
export function formatInr(amountInr: number): string {
  const paise = toPaise(amountInr);
  const value = fromPaise(paise);
  const hasFractionalPaise = paise % 100 !== 0;
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: hasFractionalPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Automatic 10% discount applies to paid EBOOK and STRATEGY products.
 * Free products (originalPrice <= 0) retain 0 price with no discount badge.
 * Courses preserve their admin price without applying this discount.
 */
export function isAutomaticDiscountEligible(
  productType: DiscountableProductType,
  originalPriceInr: number
): boolean {
  if (originalPriceInr <= 0) return false;
  return productType === "EBOOK" || productType === "STRATEGY";
}

export function calculateProductPricing(
  rawOriginalPriceInr: number,
  productType: DiscountableProductType = "EBOOK"
): ProductPricingBreakdown {
  const originalPricePaise = toPaise(Number(rawOriginalPriceInr));
  const originalPriceInr = fromPaise(originalPricePaise);

  if (!isAutomaticDiscountEligible(productType, originalPriceInr)) {
    return {
      originalPriceInr,
      originalPricePaise,
      autoDiscountPercent: 0,
      autoDiscountInr: 0,
      autoDiscountPaise: 0,
      sellingPriceInr: originalPriceInr,
      sellingPricePaise: originalPricePaise,
      hasAutomaticDiscount: false,
    };
  }

  const autoDiscountPaise = Math.round((originalPricePaise * AUTOMATIC_DISCOUNT_PERCENT) / 100);
  const sellingPricePaise = Math.max(0, originalPricePaise - autoDiscountPaise);

  return {
    originalPriceInr,
    originalPricePaise,
    autoDiscountPercent: AUTOMATIC_DISCOUNT_PERCENT,
    autoDiscountInr: fromPaise(autoDiscountPaise),
    autoDiscountPaise,
    sellingPriceInr: fromPaise(sellingPricePaise),
    sellingPricePaise,
    hasAutomaticDiscount: autoDiscountPaise > 0,
  };
}

/**
 * Computes coupon discount strictly against a base INR amount in integer paise
 * (without applying a second automatic discount).
 */
export function calculateCouponDiscountPaise(
  baseAmountPaise: number,
  coupon: CouponRuleInput
): number {
  if (baseAmountPaise <= 0) return 0;

  let couponDiscountPaise = 0;
  const val = Number(coupon.discountValue);
  if (!Number.isFinite(val) || val <= 0) return 0;

  if (coupon.discountType === "PERCENTAGE") {
    couponDiscountPaise = Math.round((baseAmountPaise * val) / 100);
    if (coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount !== undefined) {
      const capPaise = toPaise(Number(coupon.maxDiscountAmount));
      if (capPaise > 0) {
        couponDiscountPaise = Math.min(couponDiscountPaise, capPaise);
      }
    }
  } else {
    couponDiscountPaise = toPaise(val);
  }

  return Math.max(0, Math.min(baseAmountPaise, couponDiscountPaise));
}

/**
 * Full server/checkout pricing pipeline:
 * 1. Computes sellingPrice from admin originalPrice after automatic 10% discount (for paid EBOOK/STRATEGY).
 * 2. Applies optional additional coupon discount strictly against discounted sellingPrice.
 */
export function calculateCheckoutPricing(
  rawOriginalPriceInr: number,
  productType: DiscountableProductType,
  coupon?: CouponRuleInput | null
): CouponPricingBreakdown {
  const base = calculateProductPricing(rawOriginalPriceInr, productType);
  const couponDiscountPaise = coupon
    ? calculateCouponDiscountPaise(base.sellingPricePaise, coupon)
    : 0;
  const finalPricePaise = Math.max(0, base.sellingPricePaise - couponDiscountPaise);
  const totalDiscountPaise = base.autoDiscountPaise + couponDiscountPaise;

  return {
    ...base,
    couponDiscountInr: fromPaise(couponDiscountPaise),
    couponDiscountPaise,
    totalDiscountInr: fromPaise(totalDiscountPaise),
    totalDiscountPaise,
    finalPriceInr: fromPaise(finalPricePaise),
    finalPricePaise,
  };
}
