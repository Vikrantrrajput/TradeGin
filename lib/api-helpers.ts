import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
} as const;

export function adminJson(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * Defense-in-depth CSRF Origin / Sec-Fetch-Site validation for state-changing admin routes.
 */
export function verifySameOrigin(req: NextRequest): NextResponse | null {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite.toLowerCase() === "cross-site") {
    return adminJson({ error: "Cross-site request rejected" }, 403);
  }

  const allowedOrigins = new Set<string>([req.nextUrl.origin]);
  const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "https";
  if (forwardedHost) {
    allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);
    allowedOrigins.add(`https://${forwardedHost}`);
    allowedOrigins.add(`http://${forwardedHost}`);
  }
  for (const envUrl of [process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.AUTH_URL]) {
    if (!envUrl) continue;
    try {
      allowedOrigins.add(new URL(envUrl).origin);
    } catch {}
  }

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (!allowedOrigins.has(new URL(origin).origin)) {
        return adminJson({ error: "Invalid request origin" }, 403);
      }
    } catch {
      return adminJson({ error: "Invalid request origin" }, 403);
    }
    return null;
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      if (!allowedOrigins.has(new URL(referer).origin)) {
        return adminJson({ error: "Invalid request referer" }, 403);
      }
    } catch {
      return adminJson({ error: "Invalid request referer" }, 403);
    }
  }

  return null;
}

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
