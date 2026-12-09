import type { NextAuthConfig } from "next-auth";

export function isArchivedAccountEmail(email?: string | null): boolean {
  if (!email) return false;
  const low = email.toLowerCase().trim();
  return (
    low.endsWith("@demo-reset.tradegin.invalid") ||
    low.endsWith("@released.tradegin.invalid")
  );
}

/**
 * Edge-safe NextAuth configuration (ZERO Prisma or Node-only imports).
 * Used by Next.js Edge middleware (`middleware.ts`) so JWT verification works
 * without bundling `@prisma/client` into Edge Runtime.
 * Node.js runtime entrypoints (`lib/auth.ts`) extend this config with live DB checks.
 */
export const authConfig = {
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: string }).role || "USER";
        token.referralCode = (user as { referralCode: string }).referralCode || "TGREF";
        token.email = user.email ?? token.email;
        token.invalidated = isArchivedAccountEmail(user.email);
        return token;
      }

      if (
        token.invalidated ||
        !token.id ||
        isArchivedAccountEmail(token.email as string | undefined)
      ) {
        return { ...token, id: "", role: "", email: "", invalidated: true };
      }

      return token;
    },
    async session({ session, token }) {
      if (token?.invalidated || !token?.id) {
        return { ...session, user: { ...session.user, id: "", role: "", email: "" } };
      }
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.referralCode = token.referralCode as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
