import "server-only";

import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { auth } from "@/auth";
import {
  listUserMemberships,
  type UserMembership,
} from "@/db/access/memberships";

export async function requireCurrentUser() {
  await connection();

  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  return session;
}

export interface WorkspaceContext {
  session: Awaited<
    ReturnType<typeof requireCurrentUser>
  >;
  membership: UserMembership;
  memberships: UserMembership[];
}

export async function requireWorkspace(
  orgSlug: string,
): Promise<WorkspaceContext> {
  const session = await requireCurrentUser();

  const memberships = await listUserMemberships(
    session.user.id,
  );

  const membership = memberships.find(
    (item) => item.orgSlug === orgSlug,
  );

  if (!membership) {
    notFound();
  }

  return {
    session,
    membership,
    memberships,
  };
}