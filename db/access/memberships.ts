import { asc, eq, sql } from "drizzle-orm";

import { db } from "../client";
import {
    memberships,
    organizations,
} from "../schema";

export interface UserMembership {
    orgId: string;
    orgName: string;
    orgSlug: string;
    role:
    | "org_admin"
    | "knowledge_admin"
    | "support_agent";
}

export async function listUserMemberships(
    userId: string,
): Promise<UserMembership[]> {
    if (!userId) {
        throw new Error("listUserMemberships 需要 userId");
    }
    return db.transaction(async (transaction) => {
        await transaction.execute(sql`
      SELECT set_config(
        'app.current_user_id',
        ${userId},
        true
      )
    `);

        return transaction
            .select({
                orgId: organizations.id,
                orgName: organizations.name,
                orgSlug: organizations.slug,
                role: memberships.role,
            })
            .from(memberships)
            .innerJoin(
                organizations,
                eq(
                    organizations.id,
                    memberships.orgId,
                ),
            )
            .where(eq(memberships.userId, userId))
            .orderBy(asc(organizations.name));
    });
}