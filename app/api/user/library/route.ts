import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  getDevPurchasesByUserId,
  getDevEbookById,
  getDevCourseById,
} from "@/lib/dev-store";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // 1. Gather all strictly PAID purchases from PostgreSQL
    let dbPurchases: any[] = [];
    try {
      dbPurchases = await prisma.purchase.findMany({
        where: { userId, paymentStatus: "PAID" },
        orderBy: { createdAt: "desc" },
      });
    } catch (dbErr) {
      console.warn("DB purchase query failed in library route:", dbErr);
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load library." },
          { status: 503 }
        );
      }
    }

    // 2. In non-production, gather dev-store purchases with paymentStatus === PAID
    const allPurchases = [...dbPurchases];
    if (process.env.NODE_ENV !== "production") {
      const devPurchases = getDevPurchasesByUserId(userId).filter(
        (p) => p.paymentStatus === "PAID"
      );
      for (const dp of devPurchases) {
        if (
          !allPurchases.some(
            (p) =>
              p.id === dp.id ||
              (p.productId === dp.productId && p.userId === dp.userId)
          )
        ) {
          allPurchases.push(dp);
        }
      }
    }

  const ebooksMap = new Map<string, any>();
    const strategiesMap = new Map<string, any>();
    const coursesMap = new Map<string, any>();

    // 3. Populate products strictly from verified paid purchases
    for (const purchase of allPurchases) {
      const pid = purchase.productId;
      const ptype = purchase.productType;

      if (ptype === "STRATEGY") {
        let dbStrategy: any = null;
        try {
          dbStrategy = await prisma.strategy.findFirst({
            where: { OR: [{ id: pid }, { slug: pid }] },
          });
        } catch {}

        if (dbStrategy) {
          strategiesMap.set(dbStrategy.id, {
            id: dbStrategy.id,
            title: dbStrategy.title,
            slug: dbStrategy.slug,
            category: dbStrategy.category || "Trading Strategy",
            market: dbStrategy.market,
            timeframe: dbStrategy.timeframe,
            pages: dbStrategy.pages || null,
            hasPdf: Boolean(dbStrategy.fileKey),
            coverImage: dbStrategy.coverImage || null,
            purchasedAt: purchase.createdAt
              ? new Date(purchase.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : "Unlocked",
          });
        }
      } else if (ptype === "EBOOK") {
        // Look up in PostgreSQL
        let dbEb: any = null;
        try {
          dbEb = await prisma.ebook.findFirst({
            where: { OR: [{ id: pid }, { slug: pid }] },
            include: { category: true },
          });
        } catch {}

        if (dbEb) {
          ebooksMap.set(dbEb.id, {
            id: dbEb.id,
            title: dbEb.title,
            slug: dbEb.slug,
            category: dbEb.category?.name || "Price Action",
            purchasedAt: purchase.createdAt
              ? new Date(purchase.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : "Unlocked",
            pages: 140,
            coverImage: dbEb.coverImage || null,
          });
        } else if (process.env.NODE_ENV !== "production") {
          const devEb = getDevEbookById(pid);
          if (devEb) {
            ebooksMap.set(devEb.id, {
              id: devEb.id,
              title: devEb.title,
              slug: devEb.slug,
              category: devEb.category || "Price Action",
              purchasedAt: purchase.createdAt
                ? new Date(purchase.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Unlocked",
              pages: devEb.pages || 120,
              coverImage: devEb.coverImage || null,
            });
          }
        }
      } else if (ptype === "COURSE") {
        // Look up in PostgreSQL
        let dbCs: any = null;
        try {
          dbCs = await prisma.course.findFirst({
            where: { OR: [{ id: pid }, { slug: pid }] },
            include: { category: true, lessons: { select: { id: true } } },
          });
        } catch {}

        if (dbCs) {
          const lessonIds = dbCs.lessons?.map((l: { id: string }) => l.id) || [];
          const totalLessons = lessonIds.length;
          let completedLessons = 0;
          if (totalLessons > 0) {
            try {
              completedLessons = await prisma.lessonProgress.count({
                where: {
                  userId,
                  lessonId: { in: lessonIds },
                  completed: true,
                },
              });
            } catch {}
          }
          const progressPercentage =
            totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

          coursesMap.set(dbCs.id, {
            id: dbCs.id,
            title: dbCs.title,
            slug: dbCs.slug,
            category: dbCs.category?.name || "Technical Analysis",
            enrolledAt: purchase.createdAt
              ? new Date(purchase.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : "Active Enrollment",
            completedLessons,
            totalLessons,
            progressPercentage,
            thumbnail: dbCs.thumbnail || null,
          });
        } else if (process.env.NODE_ENV !== "production") {
          const devCs = getDevCourseById(pid);
          if (devCs) {
            coursesMap.set(devCs.id, {
              id: devCs.id,
              title: devCs.title,
              slug: devCs.slug,
              category: devCs.category || "Technical Analysis",
              enrolledAt: purchase.createdAt
                ? new Date(purchase.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Active Enrollment",
              completedLessons: 0,
              totalLessons: devCs.lessonsCount || (devCs.lessons?.length || 12),
              progressPercentage: 0,
              thumbnail: devCs.thumbnail || null,
            });
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      ebooks: Array.from(ebooksMap.values()),
      strategies: Array.from(strategiesMap.values()),
      courses: Array.from(coursesMap.values()),
    });
  } catch (error: any) {
    console.error("Error fetching user library:", error);
    return NextResponse.json(
      { error: "Failed to fetch user library" },
      { status: 500 }
    );
  }
}
