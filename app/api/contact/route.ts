import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { z } from "zod";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").max(150),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(200),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(2000),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`contact:${clientIp}`, {
      limit: 5,
      windowMs: 60000,
      failClosed: true,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many inquiries sent. Please wait a minute before trying again." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid inquiry details." },
        { status: 400 }
      );
    }

    const { name, email, subject, message } = parsed.data;

    try {
      await prisma.auditLog.create({
        data: {
          action: "PUBLIC_CONTACT_INQUIRY",
          entityType: "ContactInquiry",
          entityId: `inq_${Date.now()}`,
          metadata: JSON.stringify({
            name,
            email,
            subject,
            message,
            receivedAt: new Date().toISOString(),
          }),
        },
      });
    } catch (dbErr) {
      console.error("Failed to persist contact inquiry:", dbErr);
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Unable to submit your inquiry right now. Please try again shortly." },
          { status: 503 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: "Inquiry received and logged for administrator review.",
    });
  } catch (error) {
    console.error("Contact submission error:", error);
    return NextResponse.json(
      { error: "Failed to submit inquiry." },
      { status: 500 }
    );
  }
}

