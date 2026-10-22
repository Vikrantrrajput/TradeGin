import Razorpay from "razorpay";

const key_id =
  process.env.RAZORPAY_KEY_ID ||
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
  "";
const key_secret = process.env.RAZORPAY_KEY_SECRET || "";

export const isRazorpayConfigured = Boolean(
  key_id &&
    key_secret &&
    !key_id.includes("placeholder") &&
    !key_id.includes("mock") &&
    !key_id.includes("your_") &&
    !key_id.includes("key_id_here") &&
    !key_secret.includes("your_") &&
    !key_secret.includes("placeholder") &&
    !key_secret.includes("mock") &&
    !key_secret.includes("secret_here") &&
    key_id.startsWith("rzp_") &&
    key_id.length > 20 &&
    key_secret.length >= 10
);

export const razorpay = new Razorpay({
  key_id: key_id || "rzp_test_placeholder",
  key_secret: key_secret || "placeholder_secret",
});
