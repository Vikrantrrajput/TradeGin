import NextAuth from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      image?: string | null;
      role: string;
      referralCode: string;
    };
  }

  interface User {
    id: string;
    name: string;
    email: string;
    image?: string | null;
    role: string;
    referralCode: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: string;
    referralCode: string;
  }
}
