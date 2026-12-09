import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { prisma } from "@/lib/db";
import { readStoreUsers, readStorePurchases } from "@/lib/dev-store-helpers";
import { z } from "zod";

const updateUserRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["USER", "ADMIN"]),
});

export async function GET(req: NextRequest) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.toLowerCase().trim();

    try {
      const dbUsers = await prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          referralCode: true,
          referredById: true,
          createdAt: true,
          purchases: {
            select: { id: true, finalPrice: true, paymentStatus: true },
          },
          ledgerEntries: {
            select: { amount: true, type: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const formatted = dbUsers.map((u) => {
        const completedPurchases = u.purchases.filter((p: any) => p.paymentStatus === "PAID");
        const balance = u.ledgerEntries.reduce(
          (acc: number, curr: any) => acc + Number(curr.amount),
          0
        );

        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          referralCode: u.referralCode,
          referredById: u.referredById,
          purchasesCount: completedPurchases.length,
          totalSpent: completedPurchases.reduce((acc: number, curr: any) => acc + Number(curr.finalPrice), 0),
          walletBalance: Math.max(0, balance),
          createdAt: u.createdAt.toISOString(),
        };
      });

      const filtered = search
        ? formatted.filter(
            (u) =>
              u.name?.toLowerCase().includes(search) ||
              u.email.toLowerCase().includes(search) ||
              u.referralCode.toLowerCase().includes(search)
          )
        : formatted;

      return NextResponse.json({ success: true, users: filtered });
    } catch {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Database service unavailable. Unable to load users." },
          { status: 503 }
        );
      }
      // Fallback to local dev store
      const devUsers = readStoreUsers();
      const devPurchases = readStorePurchases();

      const formatted = devUsers.map((u: any) => {
        const userPurchases = devPurchases.filter(
          (p: any) => p.userId === u.id && p.paymentStatus === "PAID"
        );
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          referralCode: u.referralCode,
          referredById: u.referredById || null,
          purchasesCount: userPurchases.length,
          totalSpent: userPurchases.reduce((acc: number, curr: any) => acc + (curr.finalPrice || 0), 0),
          walletBalance: 0,
          createdAt: u.createdAt,
        };
      });

      const filtered = search
        ? formatted.filter(
            (u) =>
              u.name?.toLowerCase().includes(search) ||
              u.email.toLowerCase().includes(search) ||
              u.referralCode.toLowerCase().includes(search)
          )
        : formatted;

      return NextResponse.json({ success: true, users: filtered });
    }
  } catch (error) {
    console.error("Admin users fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { session, error } = await requireAdmin();
    if (error) return error;

    const body = await req.json();
    const parsed = updateUserRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid role payload" }, { status: 400 });
    }

    const { userId, role } = parsed.data;

    if (session?.user?.id === userId && role !== "ADMIN") {
      return NextResponse.json(
        { error: "Administrators cannot revoke their own ADMIN role." },
        { status: 400 }
      );
    }

    try {
      await prisma.user.update({
        where: { id: userId },
        data: { role },
      });
      await prisma.auditLog
        .create({
          data: {
            userId: session?.user?.id,
            action: "ADMIN_USER_ROLE_UPDATED",
            entityType: "User",
            entityId: userId,
            metadata: JSON.stringify({ newRole: role }),
          },
        })
        .catch(() => {});
      return NextResponse.json({ success: true, message: `User role updated to ${role}` });
    } catch (dbErr) {
      console.error("Database error updating user role:", dbErr);
      return NextResponse.json(
        { error: "Database service unavailable to update user role. Operation failed closed." },
        { status: 503 }
      );
    }
  } catch (error) {
    console.error("Admin user role update error:", error);
    return NextResponse.json({ error: "Failed to update role" }, { status: 500 });
  }
}