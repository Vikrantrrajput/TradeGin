import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getAppBaseUrl,
  isEmailConfigured,
  sendPasswordResetEmail,
} from "@/lib/email";

const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(150),
});

const RESET_TOKEN_TTL_MINUTES = 30;
const GENERIC_SUCCESS_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const ipLimit = await checkRateLimit(`forgot_pw_ip:${clientIp}`, {
      limit: 5,
      windowMs: 60_000,
      failClosed: true,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many password reset requests. Please wait a minute and try again." },
        { status: 429, headers: { "Retry-After": ipLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = forgotPasswordRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email address." },
        { status: 400 }
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase().trim();

    // Fail honestly BEFORE consuming email rate limit or looking up the user
    if (!isEmailConfigured()) {
      return NextResponse.json(
        {
          error:
            "Automated email password recovery is not yet configured on this environment. Please contact your platform administrator.",
          code: "EMAIL_PROVIDER_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    // Per-email throttling to prevent inbox flooding
    const emailHash = crypto.createHash("sha256").update(normalizedEmail).digest("hex").slice(0, 16);
    const emailLimit = await checkRateLimit(`forgot_pw_email:${emailHash}`, {
      limit: 3,
      windowMs: 5 * 60_000,
      failClosed: true,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many reset requests for this address. Please check your inbox or wait a few minutes." },
        { status: 429, headers: { "Retry-After": emailLimit.retryAfterSeconds.toString() } }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
      },
    });

    // Account-enumeration protection: always return identical generic 200 for unknown emails
    if (!user || !user.passwordHash) {
      return NextResponse.json({
        success: true,
        message: GENERIC_SUCCESS_MESSAGE,
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);
    const expires = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000);

    // Invalidate prior unused tokens and issue the new single-use hashed token atomically
    const createdToken = await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, used: false },
        data: { used: true },
      });

      return tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expires,
          used: false,
        },
        select: { id: true },
      });
    });

    const resetUrl = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      recipientName: user.name,
      resetUrl,
      expiresMinutes: RESET_TOKEN_TTL_MINUTES,
    });

    if (!emailResult.sent) {
      // Do not leave an active unused token if delivery failed, and never falsely report success
      await prisma.passwordResetToken
        .update({
          where: { id: createdToken.id },
          data: { used: true },
        })
        .catch(() => {});

      console.error("Password reset email dispatch failed:", {
        userId: user.id,
        error: emailResult.error,
      });

      return NextResponse.json(
        {
          error: "Unable to send password reset email right now. Please try again shortly.",
        },
        { status: 502 }
      );
    }

    await prisma.auditLog
      .create({
        data: {
          userId: user.id,
          action: "PASSWORD_RESET_REQUESTED",
          entityType: "User",
          entityId: user.id,
          metadata: JSON.stringify({
            messageId: emailResult.messageId || null,
            expiresAt: expires.toISOString(),
          }),
        },
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  } catch (err) {
    console.error("Forgot-password error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Unable to process password reset request right now." },
      { status: 500 }
    );
  }
}
