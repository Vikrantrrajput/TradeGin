import { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tradegin.com";

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/ebooks",
    "/courses",
    "/strategies",
    "/blog",
    "/about",
    "/contact",
    "/faq",
    "/terms",
    "/privacy",
    "/refund-policy",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: route === "" ? 1.0 : 0.8,
  }));

  const categories: MetadataRoute.Sitemap = [
    "technical-analysis",
    "price-action",
    "options-trading",
    "psychology",
    "order-flow",
    "strategies",
  ].map((slug) => ({
    url: `${baseUrl}/categories/${slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const ebooks: MetadataRoute.Sitemap = [
    "mastering-price-action-trading",
    "options-greeks-strategies",
    "risk-management-mindset",
    "technical-indicators-decoded",
  ].map((slug) => ({
    url: `${baseUrl}/ebooks/${slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.9,
  }));

  const courses: MetadataRoute.Sitemap = [
    "complete-stock-market-masterclass",
    "bank-nifty-options-playbook",
    "institutional-order-flow",
    "intraday-momentum-blueprint",
  ].map((slug) => ({
    url: `${baseUrl}/courses/${slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.9,
  }));

  const blogPosts: MetadataRoute.Sitemap = [
    "5-price-action-patterns-index-traders",
    "option-greeks-demystified-implied-volatility",
    "the-one-percent-risk-rule-position-sizing",
    "order-flow-delta-divergence-explained",
  ].map((slug) => ({
    url: `${baseUrl}/blog/${slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  return [...staticRoutes, ...categories, ...ebooks, ...courses, ...blogPosts];
}