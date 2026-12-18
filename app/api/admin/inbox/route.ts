import { NextRequest } from "next/server";
import { ContactMessageStatus, Prisma } from "@prisma/client";
import { adminJson, requireAdmin, verifyLiveDbAdmin, verifySameOrigin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { z } from "zod";

const ALLOWED_STATUSES = ["ALL", "UNREAD", "READ", "RESOLVED"] as const;

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, "Select at least one message.").max(100, "Maximum 100 messages per bulk delete."),
});

export async function getInboxStatusCounts() {
  const grouped = await prisma.contactMessage.groupBy({
    by: ["status"],
    _count: { _all: true },
  });

  const counts = { total: 0, unread: 0, read: 0, resolved: 0 };
  for (const row of grouped) {
    const c = row._count._all;
    counts.total += c;
    if (row.status === ContactMessageStatus.UNREAD) counts.unread = c;
    else if (row.status === ContactMessageStatus.READ) counts.read = c;
    else if (row.status === ContactMessageStatus.RESOLVED) counts.resolved = c;
  }
  return counts;
}

export async function GET(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveError = await verifyLiveDbAdmin(session.user.id);
    if (liveError) return liveError;

    const sp = req.nextUrl.searchParams;
    const summaryOnly = sp.get("summaryOnly") === "1";

    const counts = await getInboxStatusCounts();
    if (summaryOnly) {
      return adminJson({ success: true, counts });
    }

    const rawStatus = (sp.get("status") || "ALL").toUpperCase();
    const statusFilter = (ALLOWED_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as (typeof ALLOWED_STATUSES)[number])
      : "ALL";

    const query = (sp.get("q") || "").trim().slice(0, 100);
    const parsedPage = Number.parseInt(sp.get("page") || "1", 10);
    const parsedLimit = Number.parseInt(sp.get("limit") || "15", 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, parsedLimit)) : 15;

    const where: Prisma.ContactMessageWhereInput = {};
    if (statusFilter !== "ALL") {
      where.status = statusFilter as ContactMessageStatus;
    }
    if (query.length > 0) {
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { email: { contains: query, mode: "insensitive" } },
        { subject: { contains: query, mode: "insensitive" } },
        { message: { contains: query, mode: "insensitive" } },
      ];
    }

    const totalMatching = await prisma.contactMessage.count({ where });
    const totalPages = Math.max(1, Math.ceil(totalMatching / limit));
    const safePage = Math.min(page, totalPages);

    const messages = await prisma.contactMessage.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (safePage - 1) * limit,
      take: limit,
      select: {
        id: true,
        userId: true,
        name: true,
        email: true,
        phone: true,
        subject: true,
        message: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        readAt: true,
        resolvedAt: true,
      },
    });

    return adminJson({
      success: true,
      counts,
      messages,
      pagination: {
        page: safePage,
        limit,
        totalMatching,
        totalPages,
      },
    });
  } catch (err) {
    console.error("Admin inbox GET error:", (err as Error)?.message || "DB error");
    return adminJson({ success: false, error: "Unable to load inbox messages." }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const csrfError = verifySameOrigin(req);
    if (csrfError) return csrfError;

    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveError = await verifyLiveDbAdmin(session.user.id);
    if (liveError) return liveError;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return adminJson({ success: false, error: "Invalid request payload." }, 400);
    }

    const parsed = bulkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return adminJson(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid message selection." },
        400
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.ids));

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.contactMessage.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true },
      });

      if (existing.length === 0) {
        return { deletedCount: 0, deletedIds: [] as string[] };
      }

      const deletedIds = existing.map((item) => item.id);
      const del = await tx.contactMessage.deleteMany({
        where: { id: { in: deletedIds } },
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "BULK_DELETE_CONTACT_MESSAGES",
          entityType: "ContactMessage",
          entityId: deletedIds.length === 1 ? deletedIds[0] : `bulk_${deletedIds.length}`,
          metadata: JSON.stringify({
            deletedCount: del.count,
            deletedIds,
          }),
        },
      });

      return { deletedCount: del.count, deletedIds };
    });

    if (result.deletedCount === 0) {
      return adminJson({ success: false, error: "No matching messages found to delete." }, 404);
    }

    const counts = await getInboxStatusCounts();
    return adminJson({
      success: true,
      deletedCount: result.deletedCount,
      counts,
    });
  } catch (err) {
    console.error("Admin inbox bulk DELETE error:", (err as Error)?.message || "DB error");
    return adminJson({ success: false, error: "Failed to delete selected messages." }, 500);
  }
}
