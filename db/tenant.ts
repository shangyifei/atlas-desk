import { and, eq, sql } from "drizzle-orm";

import { db } from "./client";
import { memberships } from "./schema";

export type TenantTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

export type MembershipRole =
  (typeof memberships.$inferSelect)["role"];

export interface TenantContext {
  userId: string;
  orgId: string;
}

export class TenantAccessError extends Error {
  constructor() {
    super("当前用户无权访问该组织");
    this.name = "TenantAccessError";
  }
}

export async function withTenantTransaction<T>(
  context: TenantContext,
  callback: (
    transaction: TenantTransaction,
    membership: { role: MembershipRole },
  ) => Promise<T>,
): Promise<T> {
  return db.transaction(async (transaction) => {
    await transaction.execute(sql`
      SELECT set_config(
        'app.current_org_id',
        ${context.orgId},
        true
      )
    `);

    await transaction.execute(sql`
      SELECT set_config(
        'app.current_user_id',
        ${context.userId},
        true
      )
    `);

    const [membership] = await transaction
      .select({
        role: memberships.role,
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.orgId, context.orgId),
          eq(memberships.userId, context.userId),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new TenantAccessError();
    }

    return callback(transaction, {
      role: membership.role,
    });
  });
}