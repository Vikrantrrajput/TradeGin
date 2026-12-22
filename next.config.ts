import type { NextConfig } from "next";

const publicStorageOrigin = (() => {
  const raw =
    process.env.STORAGE_PUBLIC_BASE_URL || process.env.R2_PUBLIC_BASE_URL || "";
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
})();

const securityHeaders = [
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
  {
    key: "Permissions-Policy",
    // Disables screen recording/display capture API, camera, microphone, and geolocation
    value: "camera=(), microphone=(), geolocation=(), display-capture=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      `img-src 'self' data: blob: https://images.unsplash.com https://*.razorpay.com https://*.r2.dev https://*.r2.cloudflarestorage.com${publicStorageOrigin ? ` ${publicStorageOrigin}` : ""}`,
      "media-src 'self' blob: https://*.r2.cloudflarestorage.com",
      "worker-src 'self' blob:",
      `connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://lumberjack-cx.razorpay.com https://*.r2.cloudflarestorage.com https://*.r2.dev${publicStorageOrigin ? ` ${publicStorageOrigin}` : ""}`,
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; "),
  },
];

const privateCacheHeaders = [
  {
    key: "Cache-Control",
    value: "no-store, no-cache, must-revalidate, proxy-revalidate",
  },
  {
    key: "Pragma",
    value: "no-cache",
  },
];

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      {
        pathname: "/api/media/**",
      },
      {
        pathname: "/covers/**",
      },
    ],
  },
  outputFileTracingIncludes: {
    "/api/user/ebooks/[id]/pdf": ["./private-assets/pdfs/*.pdf"],
    "/api/user/ebooks/[id]/pdf/file": ["./private-assets/pdfs/*.pdf"],
    "/api/user/strategies/[id]/pdf": ["./private-assets/pdfs/*.pdf"],
    "/api/user/strategies/[id]/pdf/file": ["./private-assets/pdfs/*.pdf"],
    "/api/admin/media/bundled": ["./private-assets/pdfs/*.pdf"],
    "/api/admin/ebooks": ["./private-assets/pdfs/*.pdf"],
    "/api/admin/strategies": ["./private-assets/pdfs/*.pdf"],
    "/api/admin/strategies/[id]": ["./private-assets/pdfs/*.pdf"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/api/admin/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/api/user/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/api/withdrawals/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/api/checkout/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/api/auth/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/admin/:path*",
        headers: privateCacheHeaders,
      },
      {
        source: "/dashboard/:path*",
        headers: privateCacheHeaders,
      },
    ];
  },
};

export default nextConfig;
