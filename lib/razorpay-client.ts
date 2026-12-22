export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }

    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface CheckoutOptions {
  productId: string;
  productType: "EBOOK" | "COURSE" | "STRATEGY";
  couponCode?: string;
  productTitle?: string;
  productPrice?: number;
  productSlug?: string;
  onSuccess?: (redirectUrl: string) => void;
  onError?: (errorMessage: string) => void;
  onClose?: () => void;
}

export async function processRazorpayCheckout({
  productId,
  productType,
  couponCode,
  productTitle,
  productPrice,
  productSlug,
  onSuccess,
  onError,
  onClose,
}: CheckoutOptions) {
  try {
    // 1. Request Order Creation from Backend
    const orderRes = await fetch("/api/checkout/razorpay/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId,
        productType,
        couponCode,
        productTitle,
        productPrice,
        productSlug,
      }),
    });

    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      throw new Error(orderData.error || "Unable to initiate order");
    }

    // 2. Direct redirect if free purchase
    if (orderData.freePurchase && orderData.redirectUrl) {
      if (onSuccess) onSuccess(orderData.redirectUrl);
      else window.location.href = orderData.redirectUrl;
      return;
    }

    // 3. Fallback simulation if running in dev without Razorpay keys
    if (orderData.simulated) {
      const confirmMock = window.confirm(
        `[TEST MODE - Simulated Razorpay Gateway]\n\nProduct: ${orderData.productName}\nAmount: ₹${orderData.amount / 100}\n\nClick OK to simulate a successful UPI/Card payment for testing.`
      );

      if (!confirmMock) {
        if (onClose) onClose();
        return;
      }

      // Call verification with simulated flag
      const verifyRes = await fetch("/api/checkout/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: orderData.orderId,
          razorpay_payment_id: `pay_sim_${Date.now()}`,
          simulated: true,
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData.error || "Simulated payment verification failed");
      }

      if (onSuccess) onSuccess(verifyData.redirectUrl);
      else window.location.href = verifyData.redirectUrl;
      return;
    }

    // 4. Load Razorpay SDK Script
    const isLoaded = await loadRazorpayScript();
    if (!isLoaded) {
      throw new Error("Razorpay SDK could not be loaded. Please check your internet connection.");
    }

    // 5. Open Razorpay Checkout Modal
    const options = {
      key: orderData.key,
      amount: orderData.amount,
      currency: orderData.currency || "INR",
      name: "TradeGin",
      description: orderData.description,
      image: "https://tradegin.in/favicon.ico",
      order_id: orderData.orderId,
      prefill: orderData.prefill,
      theme: {
        color: "#059669", // emerald-600
      },
      handler: async function (response: any) {
        try {
          const verifyRes = await fetch("/api/checkout/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });

          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            throw new Error(verifyData.error || "Payment verification failed");
          }

          if (onSuccess) {
            onSuccess(verifyData.redirectUrl);
          } else {
            window.location.href = verifyData.redirectUrl;
          }
        } catch (verifyErr: any) {
          if (onError) onError(verifyErr.message || "Verification failed");
          else alert(verifyErr.message || "Payment verification failed");
        }
      },
      modal: {
        ondismiss: function () {
          if (onClose) onClose();
        },
      },
    };

    const rzp = new (window as any).Razorpay(options);
    rzp.on("payment.failed", function (response: any) {
      if (onError) {
        onError(response.error?.description || "Payment failed at gateway");
      } else {
        alert(response.error?.description || "Payment failed");
      }
    });
    rzp.open();
  } catch (err: any) {
    if (onError) onError(err.message || "Checkout error");
    else alert(err.message || "Checkout error");
  }
}
