import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Role } from "@prisma/client";
import { NextResponse } from "next/server";

/**
 * Get the authenticated session from an API route.
 * Returns null if not authenticated.
 */
export async function getSession() {
  return auth();
}

/**
 * Require authentication. Returns the session or sends 401.
 */
export async function requireAuth() {
  const session = await auth();
  if (!session?.user?.id) {
    return { session: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session, error: null };
}

/**
 * Require admin role. Returns session or sends 403.
 */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { session: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.role !== "ADMIN") {
    return { session: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session, error: null };
}

/**
 * Verify live DB role & active non-archived status for sensitive admin mutations.
 */
export async function verifyLiveDbAdmin(userId: string): Promise<NextResponse | null> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, email: true },
    });
    const emailLower = user?.email?.toLowerCase() ?? "";
    if (
      !user ||
      user.role !== Role.ADMIN ||
      emailLower.endsWith("@demo-reset.tradegin.invalid") ||
      emailLower.endsWith("@released.tradegin.invalid")
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return null;
  } catch {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }
}

/**
 * Standard API success response
 */
export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, ...data }, { status });
}

/**
 * Standard API error response
 */
export function apiError(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}
