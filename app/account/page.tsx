import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";

import {
  auth,
  unstable_update,
} from "@/auth";
import { listUserMemberships } from "@/db/access/memberships";
import { knowledgeSpaces } from "@/db/schema";
import { withTenantTransaction } from "@/db/tenant";

const roleLabels = {
  org_admin: "组织管理员",
  knowledge_admin: "知识管理员",
  support_agent: "客服专员",
} as const;

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Suspense fallback={<p>正在读取账户...</p>}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function switchOrganization(formData: FormData) {
  "use server";

  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const parsed = z
    .string()
    .uuid()
    .safeParse(formData.get("orgId"));

  if (!parsed.success) {
    throw new Error("组织 ID 不合法");
  }

  const orgId = parsed.data;
  const userId = session.user.id;

  // 该调用会验证用户是否真的属于所选组织。
  await withTenantTransaction(
    {
      userId,
      orgId,
    },
    async () => undefined,
  );

  await unstable_update({
    activeOrgId: orgId,
  });

  redirect("/account");
}

async function AccountContent() {
  await connection();

  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;
  const memberships =
    await listUserMemberships(userId);

  if (memberships.length === 0) {
    return <p>当前账号还没有加入任何组织。</p>;
  }

  const activeMembership =
    memberships.find(
      (membership) =>
        membership.orgId === session.activeOrgId,
    ) ?? memberships[0];

  const spaces = await withTenantTransaction(
    {
      userId,
      orgId: activeMembership.orgId,
    },
    async (transaction) => {
      return transaction
        .select({
          name: knowledgeSpaces.name,
        })
        .from(knowledgeSpaces)
        .orderBy(asc(knowledgeSpaces.name));
    },
  );

  return (
    <div>
      <h1 className="text-3xl font-bold">
        你好，{session.user.name}
      </h1>

      <section className="mt-8 rounded-xl border p-6">
        <h2 className="text-xl font-semibold">
          当前组织
        </h2>

        <p className="mt-2">
          {activeMembership.orgName}
        </p>

        <p className="text-sm text-gray-500">
          角色：
          {roleLabels[activeMembership.role]}
        </p>

        <form
          action={switchOrganization}
          className="mt-4 flex gap-3"
        >
          <select
            name="orgId"
            defaultValue={activeMembership.orgId}
            className="rounded-lg border px-3 py-2"
          >
            {memberships.map((membership) => (
              <option
                key={membership.orgId}
                value={membership.orgId}
              >
                {membership.orgName}
                {" — "}
                {roleLabels[membership.role]}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-white"
          >
            切换组织
          </button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">
          知识空间
        </h2>

        <ul className="mt-3 space-y-2">
          {spaces.map((space) => (
            <li
              key={space.name}
              className="rounded-lg border px-4 py-2"
            >
              {space.name}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}