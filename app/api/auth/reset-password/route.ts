import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const DISALLOWED_PASSWORDS = new Set([
  "admin@12345",
  "student@12345",
  "change-this-in-production",
  "password",
  "password123",
  "admin123",
  "admin1234",
  "12345678",
  "123456789",
  "tradegin",
  "tradegin123",
]);

const resetPasswordBodySchema = z.object({
  token: z.string().trim().min(32, "Invalid reset token").max(256),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password is too long")
    .regex(/[A-Za-z]/, "Password must contain at least one letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Validate reset token status without consuming it.
 */
export async function GET(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`reset_pw_check:${clientIp}`, {
      limit: 20,
      windowMs: 60_000,
      failClosed: true,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { valid: false, error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const token = new URL(req.url).searchParams.get("token")?.trim() || "";
    if (!token || token.length < 32) {
      return NextResponse.json({ valid: false, error: "Invalid or missing reset token." }, { status: 400 });
    }

    const tokenHash = hashResetToken(token);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { used: true, expires: true },
    });

    if (!record || record.used || record.expires.getTime() <= Date.now()) {
      return NextResponse.json(
        { valid: false, error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    return NextResponse.json({ valid: true });
  } catch (err) {
    console.error("Reset-password validation error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { valid: false, error: "Unable to validate reset link." },
      { status: 500 }
    );
  }
}

/**
 * Atomically consume single-use reset token and update password hash.
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`reset_pw_post:${clientIp}`, {
      limit: 10,
      windowMs: 60_000,
      failClosed: true,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many password reset attempts. Please wait a moment and try again." },
        { status: 429, headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() } }
      );
    }

    const body = await req.json();
    const parsed = resetPasswordBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password reset submission." },
        { status: 400 }
      );
    }

    const { token, password } = parsed.data;
    if (DISALLOWED_PASSWORDS.has(password.toLowerCase())) {
      return NextResponse.json(
        { error: "Please choose a stronger, less predictable password." },
        { status: 400 }
      );
    }

    const tokenHash = hashResetToken(token);
    const existing = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, used: true, expires: true },
    });

    if (!existing || existing.used || existing.expires.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "This password reset link is invalid, expired, or has already been used." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();

    const updatedUserId = await prisma.$transaction(async (tx) => {
      // Atomic single-use claim prevents concurrent double-consumption
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: existing.id,
          used: false,
          expires: { gt: now },
        },
        data: { used: true },
      });

      if (claimed.count !== 1) {
        return null;
      }

      // Invalidate any other unused reset tokens for this user
      await tx.passwordResetToken.updateMany({
        where: {
          userId: existing.userId,
          used: false,
        },
        data: { used: true },
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: { passwordHash },
      });

      await tx.auditLog.create({
        data: {
          userId: existing.userId,
          action: "PASSWORD_RESET_COMPLETED",
          entityType: "User",
          entityId: existing.userId,
        },
      });

      return existing.userId;
    });

    if (!updatedUserId) {
      return NextResponse.json(
        { error: "This password reset link is invalid, expired, or has already been used." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your password has been updated. You can now sign in with your new password.",
    });
  } catch (err) {
    console.error("Reset-password submit error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Unable to reset password right now. Please try again." },
      { status: 500 }
    );
  }
}

