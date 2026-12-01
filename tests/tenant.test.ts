import "dotenv/config";

import { afterAll, describe, expect, it } from "vitest";

import { dbClient } from "../db/client";
import { knowledgeSpaces } from "../db/schema";
import {
  TenantAccessError,
  withTenantTransaction,
} from "../db/tenant";

const ids = {
  aijiaOrg: "00000000-0000-4000-8000-000000000001",
  shiguoOrg: "00000000-0000-4000-8000-000000000002",
  shangyifei: "10000000-0000-4000-8000-000000000001",
  zhangsan: "10000000-0000-4000-8000-000000000002",
} as const;

afterAll(async () => {
  await dbClient.end({ timeout: 5 });
});

describe("事务级租户上下文", () => {
  it("Shangyifei 在爱伽健康 中获得 org_admin 权限", async () => {
    const result = await withTenantTransaction(
      {
        userId: ids.shangyifei,
        orgId: ids.aijiaOrg,
      },
      async (transaction, membership) => {
        const spaces = await transaction
          .select({
            name: knowledgeSpaces.name,
          })
          .from(knowledgeSpaces);

        return {
          role: membership.role,
          spaces: spaces.map((space) => space.name),
        };
      },
    );

    expect(result.role).toBe("org_admin");
    expect(result.spaces).toHaveLength(2);
    expect(result.spaces).toContain("产品文档");
    expect(result.spaces).toContain("内部 SOP");
  });

  it("Shangyifei 在拾果健康 中获得 support_agent 权限", async () => {
    const result = await withTenantTransaction(
      {
        userId: ids.shangyifei,
        orgId: ids.shiguoOrg,
      },
      async (transaction, membership) => {
        const spaces = await transaction
          .select({
            name: knowledgeSpaces.name,
          })
          .from(knowledgeSpaces);

        return {
          role: membership.role,
          spaces: spaces.map((space) => space.name),
        };
      },
    );

    expect(result.role).toBe("support_agent");
    expect(result.spaces).toEqual(["企业版 FAQ"]);
  });

  it("Zhangsan 不能伪装成拾果健康 成员", async () => {
    await expect(
      withTenantTransaction(
        {
          userId: ids.zhangsan,
          orgId: ids.shiguoOrg,
        },
        async () => "不应执行到这里",
      ),
    ).rejects.toBeInstanceOf(TenantAccessError);
  });
});