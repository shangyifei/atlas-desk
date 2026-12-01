import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    activeOrgId?: string | null;
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    activeOrgId?: string | null;
  }
}

export {};