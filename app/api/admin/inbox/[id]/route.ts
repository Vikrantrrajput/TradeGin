import { NextRequest } from "next/server";
import { ContactMessageStatus } from "@prisma/client";
import { adminJson, requireAdmin, verifyLiveDbAdmin, verifySameOrigin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { getInboxStatusCounts } from "@/app/api/admin/inbox/route";
import { z } from "zod";

const patchSchema = z.object({
  action: z.enum(["MARK_READ", "MARK_UNREAD", "RESOLVE", "REOPEN"]),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const csrfError = verifySameOrigin(req);
    if (csrfError) return csrfError;

    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveError = await verifyLiveDbAdmin(session.user.id);
    if (liveError) return liveError;

    const { id } = await params;
    const messageId = id?.trim();
    if (!messageId) {
      return adminJson({ success: false, error: "Invalid message ID." }, 400);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return adminJson({ success: false, error: "Invalid request payload." }, 400);
    }

    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return adminJson({ success: false, error: "Invalid status action." }, 400);
    }

    const existing = await prisma.contactMessage.findUnique({
      where: { id: messageId },
      select: { id: true, status: true, readAt: true, resolvedAt: true },
    });
    if (!existing) {
      return adminJson({ success: false, error: "Message not found." }, 404);
    }

    const now = new Date();
    let updateData: {
      status: ContactMessageStatus;
      readAt?: Date | null;
      resolvedAt?: Date | null;
    };

    switch (parsed.data.action) {
      case "MARK_READ":
        updateData = {
          status: ContactMessageStatus.READ,
          readAt: existing.readAt ?? now,
          resolvedAt: null,
        };
        break;
      case "MARK_UNREAD":
        updateData = {
          status: ContactMessageStatus.UNREAD,
          readAt: null,
          resolvedAt: null,
        };
        break;
      case "RESOLVE":
        updateData = {
          status: ContactMessageStatus.RESOLVED,
          readAt: existing.readAt ?? now,
          resolvedAt: now,
        };
        break;
      case "REOPEN":
        updateData = {
          status: ContactMessageStatus.READ,
          readAt: existing.readAt ?? now,
          resolvedAt: null,
        };
        break;
    }

    const updated = await prisma.contactMessage.update({
      where: { id: messageId },
      data: updateData,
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

    const counts = await getInboxStatusCounts();
    return adminJson({ success: true, message: updated, counts });
  } catch (err) {
    console.error("Admin inbox PATCH error:", (err as Error)?.message || "DB error");
    return adminJson({ success: false, error: "Unable to update message status." }, 500);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const csrfError = verifySameOrigin(req);
    if (csrfError) return csrfError;

    const { session, error } = await requireAdmin();
    if (error || !session?.user?.id) return error!;

    const liveError = await verifyLiveDbAdmin(session.user.id);
    if (liveError) return liveError;

    const { id } = await params;
    const messageId = id?.trim();
    if (!messageId) {
      return adminJson({ success: false, error: "Invalid message ID." }, 400);
    }

    const deleted = await prisma.$transaction(async (tx) => {
      const existing = await tx.contactMessage.findUnique({
        where: { id: messageId },
        select: { id: true },
      });
      if (!existing) return false;

      await tx.contactMessage.delete({ where: { id: messageId } });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "DELETE_CONTACT_MESSAGE",
          entityType: "ContactMessage",
          entityId: messageId,
          metadata: JSON.stringify({ deletedId: messageId }),
        },
      });
      return true;
    });

    if (!deleted) {
      return adminJson({ success: false, error: "Message not found." }, 404);
    }

    const counts = await getInboxStatusCounts();
    return adminJson({ success: true, deletedId: messageId, counts });
  } catch (err) {
    console.error("Admin inbox DELETE error:", (err as Error)?.message || "DB error");
    return adminJson({ success: false, error: "Unable to delete message." }, 500);
  }
}
