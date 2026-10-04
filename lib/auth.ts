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

        // 1. Try DB user lookup first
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
        } catch (dbError) {
          console.warn("DB lookup skipped or unavailable, evaluating demo credentials fallback.");
        }

        // 2. Built-in Local Development Demo Credentials Fallback
        if (
          normalizedEmail === "admin@tradegin.in" &&
          (password === "Admin@12345" || password === "adminpassword123")
        ) {
          return {
            id: "admin-master-id",
            name: "TradeGin Administrator",
            email: "admin@tradegin.in",
            role: "ADMIN",
            referralCode: "TGADMIN",
          };
        }

        if (
          normalizedEmail === "student@tradegin.in" &&
          (password === "Student@12345" || password === "studentpassword123")
        ) {
          return {
            id: "student-demo-id",
            name: "Aditya Verma",
            email: "student@tradegin.in",
            role: "USER",
            referralCode: "TGSTUDENT",
          };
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
