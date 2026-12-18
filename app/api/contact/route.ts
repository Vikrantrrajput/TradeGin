import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NO_STORE_HEADERS } from "@/lib/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  CONTACT_SUCCESS_MESSAGE,
  contactSubmissionSchema,
  hashContactIp,
  hashContactSubmission,
} from "@/lib/contact";

const DB_RATE_LIMIT_MAX = 5;
const DB_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request payload." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json(
        { success: false, error: "Invalid request payload." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = contactSubmissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Please fill in all required fields validly.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { name, email, phone, subject, message, website } = parsed.data;

    // Honeypot anti-bot check
    if (website && website.trim().length > 0) {
      return NextResponse.json(
        { success: false, error: "Unable to process submission." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const clientIp = getClientIp(req);
    const ipHash = hashContactIp(clientIp);
    const submissionHash = hashContactSubmission(email, subject, message);

    // Fast pre-check limiter before DB
    const fastRateLimit = await checkRateLimit(`contact:${ipHash}`, {
      limit: DB_RATE_LIMIT_MAX,
      windowMs: DB_RATE_LIMIT_WINDOW_MS,
      failClosed: false,
    });
    if (!fastRateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many messages sent recently. Please wait a few minutes before trying again.",
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": fastRateLimit.retryAfterSeconds.toString(),
          },
        }
      );
    }

    // Associate authenticated user strictly via server-side session
    let verifiedUserId: string | null = null;
    try {
      const session = await auth();
      if (session?.user?.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { id: true, email: true },
        });
        const emailLower = dbUser?.email?.toLowerCase() ?? "";
        if (
          dbUser &&
          !emailLower.endsWith("@demo-reset.tradegin.invalid") &&
          !emailLower.endsWith("@released.tradegin.invalid")
        ) {
          verifiedUserId = dbUser.id;
        }
      }
    } catch {
      // Proceed cleanly as guest if session lookup encounters an error
      verifiedUserId = null;
    }

    try {
      const now = Date.now();
      const rateWindowStart = new Date(now - DB_RATE_LIMIT_WINDOW_MS);
      const duplicateWindowStart = new Date(now - DUPLICATE_WINDOW_MS);

      const [recentIpCount, recentDuplicate] = await Promise.all([
        prisma.contactMessage.count({
          where: {
            ipHash,
            createdAt: { gte: rateWindowStart },
          },
        }),
        prisma.contactMessage.findFirst({
          where: {
            submissionHash,
            createdAt: { gte: duplicateWindowStart },
          },
          select: { id: true },
        }),
      ]);

      if (recentIpCount >= DB_RATE_LIMIT_MAX) {
        return NextResponse.json(
          {
            success: false,
            error: "Too many messages sent recently. Please wait a few minutes before trying again.",
          },
          {
            status: 429,
            headers: {
              ...NO_STORE_HEADERS,
              "Retry-After": "600",
            },
          }
        );
      }

      if (recentDuplicate) {
        return NextResponse.json(
          {
            success: false,
            error: "This message was already submitted moments ago. Please wait before sending again.",
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }

      const created = await prisma.contactMessage.create({
        data: {
          userId: verifiedUserId,
          name,
          email,
          phone,
          subject,
          message,
          status: "UNREAD",
          ipHash,
          submissionHash,
        },
        select: {
          id: true,
          createdAt: true,
        },
      });

      return NextResponse.json(
        {
          success: true,
          id: created.id,
          message: CONTACT_SUCCESS_MESSAGE,
        },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    } catch (dbErr) {
      console.error("Failed to store contact message in database:", (dbErr as Error)?.message || "DB error");
      return NextResponse.json(
        {
          success: false,
          error: "Unable to submit your message right now. Please try again shortly.",
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
  } catch (err) {
    console.error("Unexpected contact route error:", (err as Error)?.message || "Unknown error");
    return NextResponse.json(
      { success: false, error: "Unable to submit your message right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
