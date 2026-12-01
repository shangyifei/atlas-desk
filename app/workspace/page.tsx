import { redirect } from "next/navigation";
import { Suspense } from "react";

import { listUserMemberships } from "@/db/access/memberships";
import { requireCurrentUser } from "@/lib/auth/workspace";

export default function WorkspaceResolverPage() {
  return (
    <main className="flex min-h-svh items-center justify-center">
      <Suspense fallback={<p>正在进入工作空间...</p>}>
        <WorkspaceResolver />
      </Suspense>
    </main>
  );
}

async function WorkspaceResolver() {
  const session = await requireCurrentUser();

  const memberships = await listUserMemberships(
    session.user.id,
  );

  if (memberships.length === 0) {
    return (
      <div className="max-w-md text-center">
        <h1 className="font-heading text-xl font-semibold">
          尚未加入组织
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          请联系组织管理员邀请你加入工作空间。
        </p>
      </div>
    );
  }

  const preferredMembership =
    memberships.find(
      (membership) =>
        membership.orgId === session.activeOrgId,
    ) ?? memberships[0];

  redirect(
    `/w/${preferredMembership.orgSlug}/dashboard`,
  );
}