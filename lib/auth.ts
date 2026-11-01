import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        const normalizedEmail = email.toLowerCase().trim();

        const isProduction = process.env.NODE_ENV === "production";

        // 1. Database User Lookup (Primary & Mandatory in Production)
        try {
          const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: {
              id: true,
              name: true,
              email: true,
              passwordHash: true,
              role: true,
              image: true,
              referralCode: true,
            },
          });

          if (user && user.passwordHash) {
            const isValid = await bcrypt.compare(password, user.passwordHash);
            if (isValid) {
              return {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                image: user.image,
                referralCode: user.referralCode,
              };
            }
          }

          // In production, do not proceed to dev-store fallback if user was not found
          if (isProduction) {
            return null;
          }
        } catch (dbError) {
          console.error("Database authentication lookup error:", dbError);
          // Production MUST fail closed on database errors
          if (isProduction) {
            return null;
          }
        }

        // 2. Check Local Dev Store (STRICTLY DEVELOPMENT ONLY: process.env.NODE_ENV !== "production")
        if (!isProduction) {
          try {
            const { getDevUserByEmail } = await import("@/lib/dev-store");
            const devUser = getDevUserByEmail(normalizedEmail);
            if (devUser) {
              const isValid = await bcrypt.compare(password, devUser.passwordHash);
              if (isValid) {
                // Security Guard: Local dev-store identities can NEVER grant ADMIN privileges
                return {
                  id: devUser.id,
                  name: devUser.name,
                  email: devUser.email,
                  role: "USER" as const,
                  referralCode: devUser.referralCode,
                };
              }
            }
          } catch (devError) {
            console.warn("Dev store check error:", devError);
          }
        }

        return null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: string }).role || "USER";
        token.referralCode = (user as { referralCode: string }).referralCode || "TGREF";
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.referralCode = token.referralCode as string;
      }
      return session;
    },
  },
});
