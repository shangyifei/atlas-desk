import { compare } from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";

import { db } from "@/db/client";
import { users } from "@/db/schema";
import { listUserMemberships } from "@/db/access/memberships";

const loginSchema = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(128),
});

export const { handlers, auth, signIn, signOut, unstable_update } =
    NextAuth({
        secret: process.env.AUTH_SECRET,

        session: {
            strategy: "jwt",
            maxAge: 60 * 60 * 8,
        },

        pages: {
            signIn: "/login",
        },

        providers: [
            Credentials({
                credentials: {
                    email: {
                        label: "邮箱",
                        type: "email",
                    },
                    password: {
                        label: "密码",
                        type: "password",
                    },
                },

                authorize: async (credentials) => {
                    const parsed = loginSchema.safeParse(credentials);

                    if (!parsed.success) {
                        return null;
                    }

                    const { email, password } = parsed.data;

                    const user = await db.transaction(
                        async (transaction) => {
                            await transaction.execute(sql`
                SELECT set_config(
                  'app.current_auth_email',
                  ${email},
                  true
                )
              `);

                            const [result] = await transaction
                                .select({
                                    id: users.id,
                                    email: users.email,
                                    name: users.name,
                                    passwordHash: users.passwordHash,
                                })
                                .from(users)
                                .where(eq(users.email, email))
                                .limit(1);

                            return result;
                        },
                    );

                    if (!user?.passwordHash) {
                        return null;
                    }

                    const passwordMatches = await compare(
                        password,
                        user.passwordHash,
                    );

                    if (!passwordMatches) {
                        return null;
                    }

                    return {
                        id: user.id,
                        email: user.email,
                        name: user.name,
                    };
                },
            }),
        ],

        callbacks: {
            async jwt({
                token,
                user,
                trigger,
                session,
            }) {
                if (user?.id) {
                    token.sub = user.id;

                    const userMemberships =
                        await listUserMemberships(user.id);

                    token.activeOrgId =
                        userMemberships[0]?.orgId ?? null;
                }

                if (
                    trigger === "update" &&
                    typeof session?.activeOrgId === "string"
                ) {
                    token.activeOrgId = session.activeOrgId;
                }

                return token;
            },
            session({ session, token }) {
                if (session.user && token.sub) {
                    session.user.id = token.sub;
                }

                if (typeof token.activeOrgId === "string") {
                    session.activeOrgId = token.activeOrgId;
                }

                return session;
            },

        },
    });