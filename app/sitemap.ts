import { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { isCoursesModuleEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tradegin.netlify.app";
  const coursesEnabled = isCoursesModuleEnabled();

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/ebooks",
    ...(coursesEnabled ? ["/courses"] : []),
    "/strategies",
    "/blog",
    "/categories",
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

  try {
    const [categories, ebooks, strategies, courses, articles] = await Promise.all([
      prisma.category.findMany({
        where: { active: true },
        select: { slug: true, updatedAt: true },
      }),
      prisma.ebook.findMany({
        where: { active: true },
        select: { slug: true, updatedAt: true },
      }),
      prisma.strategy.findMany({
        where: { active: true },
        select: { slug: true, updatedAt: true },
      }),
      coursesEnabled
        ? prisma.course.findMany({
            where: { active: true },
            select: { slug: true, updatedAt: true },
          })
        : Promise.resolve([]),
      prisma.article.findMany({
        where: { active: true },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
      url: `${baseUrl}/categories/${c.slug}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    const ebookRoutes: MetadataRoute.Sitemap = ebooks.map((b) => ({
      url: `${baseUrl}/ebooks/${b.slug}`,
      lastModified: b.updatedAt,
      changeFrequency: "weekly",
      priority: 0.9,
    }));

    const strategyRoutes: MetadataRoute.Sitemap = strategies.map((s) => ({
      url: `${baseUrl}/strategies/${s.slug}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly",
      priority: 0.9,
    }));

    const courseRoutes: MetadataRoute.Sitemap = courses.map((c) => ({
      url: `${baseUrl}/courses/${c.slug}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly",
      priority: 0.9,
    }));

    const articleRoutes: MetadataRoute.Sitemap = articles.map((a) => ({
      url: `${baseUrl}/blog/${a.slug}`,
      lastModified: a.updatedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    }));

    return [
      ...staticRoutes,
      ...categoryRoutes,
      ...ebookRoutes,
      ...strategyRoutes,
      ...courseRoutes,
      ...articleRoutes,
    ];
  } catch {
    return staticRoutes;
  }
}
