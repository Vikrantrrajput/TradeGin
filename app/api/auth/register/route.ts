import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isArchivedAccountEmail } from "@/lib/auth.config";
import { getDevUserByEmail, createDevUser, getDevUserByReferralCode } from "@/lib/dev-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import crypto from "crypto";

const registerBodySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  referralCode: z.string().optional(),
});

function generateReferralCode(): string {
  return "TG" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimit(`register:${clientIp}`, { limit: 5, windowMs: 60000, failClosed: true });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": rateLimit.retryAfterSeconds.toString() },
        }
      );
    }

    const body = await req.json();
    const parsed = registerBodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input data" },
        { status: 400 }
      );
    }

    const { name, email, password, referralCode } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const isProduction = process.env.NODE_ENV === "production";

    // Check dev store for existing user ONLY in non-production
    if (!isProduction) {
      const devExisting = getDevUserByEmail(normalizedEmail);
      if (devExisting) {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }
    }

    // Try PostgreSQL via Prisma
    let dbAvailable = false;
    try {
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser) {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }

      dbAvailable = true;

      // Check referrer if code provided (exclude archived accounts)
      let referrerId: string | null = null;
      if (referralCode && referralCode.trim()) {
        const referrer = await prisma.user.findUnique({
          where: { referralCode: referralCode.toUpperCase().trim() },
          select: { id: true, email: true },
        });
        if (referrer && !isArchivedAccountEmail(referrer.email)) {
          referrerId = referrer.id;
        }
      }

      // Generate unique referral code for this new user
      let userReferralCode = generateReferralCode();
      let isCodeUnique = false;
      let attempts = 0;
      while (!isCodeUnique && attempts < 5) {
        const existing = await prisma.user.findUnique({
          where: { referralCode: userReferralCode },
        });
        if (!existing) {
          isCodeUnique = true;
        } else {
          userReferralCode = generateReferralCode();
          attempts++;
        }
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 12);

      // Create user and referral attribution atomically in one transaction
      const newUser = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            name,
            email: normalizedEmail,
            passwordHash,
            role: "USER",
            referralCode: userReferralCode,
            referredById: referrerId,
          },
        });

        if (referrerId) {
          await tx.referral.create({
            data: {
              referrerId,
              referredUserId: createdUser.id,
              status: "PENDING",
              rewardAmount: 0,
            },
          });
        }

        return createdUser;
      });

      return NextResponse.json(
        {
          success: true,
          user: {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
            referralCode: newUser.referralCode,
          },
        },
        { status: 201 }
      );
    } catch (dbError: any) {
      if (dbError?.code === "P2002") {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }
      console.warn(
        "PostgreSQL database unavailable or unreachable during registration:",
        dbError instanceof Error ? dbError.message : dbError
      );
      if (isProduction) {
        return NextResponse.json(
          { error: "Database service unavailable. Please try again later." },
          { status: 503 }
        );
      }
    }

    // Fallback: Save to Local Dev Store when DB is offline
    let referrerId: string | null = null;
    if (referralCode) {
      const refUser = getDevUserByReferralCode(referralCode);
      if (refUser) {
        referrerId = refUser.id;
      }
    }

    const userReferralCode = generateReferralCode();
    const passwordHash = await bcrypt.hash(password, 12);

    const newDevUser = createDevUser({
      name,
      email: normalizedEmail,
      passwordHash,
      referralCode: userReferralCode,
      referredById: referrerId,
      role: "USER",
    });

    return NextResponse.json(
      {
        success: true,
        user: {
          id: newDevUser.id,
          name: newDevUser.name,
          email: newDevUser.email,
          referralCode: newDevUser.referralCode,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Registration failed. Please check your details and try again." },
      { status: 500 }
    );
  }
}
