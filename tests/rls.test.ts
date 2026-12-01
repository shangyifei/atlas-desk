import "dotenv/config";

import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const appDatabaseUrl = process.env.APP_DATABASE_URL;

if (!appDatabaseUrl) {
  throw new Error("缺少 APP_DATABASE_URL");
}

const sql = postgres(appDatabaseUrl, {
  max: 1,
});

const ids = {
  aijiaOrg: "00000000-0000-4000-8000-000000000001",
  shiguoOrg: "00000000-0000-4000-8000-000000000002",
} as const;

afterAll(async () => {
  await sql.end({ timeout: 5 });
});

describe("RLS 多租户隔离", () => {
  it("爱伽健康 只能读取自己的知识空间", async () => {
    const rows = await sql.begin(async (tx) => {
      await tx`
        SELECT set_config(
          'app.current_org_id',
          ${ids.aijiaOrg},
          true
        )
      `;

      return tx`
        SELECT name
        FROM knowledge_spaces
        ORDER BY name
      `;
    });

    const names = rows.map((row) => row.name);

    expect(names).toHaveLength(2);
    expect(names).toContain("产品文档");
    expect(names).toContain("内部 SOP");
    expect(names).not.toContain("企业版 FAQ");
  });

  it("拾果健康 只能读取自己的知识空间", async () => {
    const rows = await sql.begin(async (tx) => {
      await tx`
        SELECT set_config(
          'app.current_org_id',
          ${ids.shiguoOrg},
          true
        )
      `;

      return tx`
        SELECT name
        FROM knowledge_spaces
        ORDER BY name
      `;
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("企业版 FAQ");
  });

  it("没有组织上下文时返回空结果", async () => {
    const rows = await sql.begin(async (tx) => {
      return tx`
        SELECT COUNT(*)::int AS count
        FROM knowledge_spaces
      `;
    });

    expect(rows[0]?.count).toBe(0);
  });

  it("禁止向其他组织写入知识空间", async () => {
    let caughtError: unknown;

    try {
      await sql.begin(async (tx) => {
        await tx`
          SELECT set_config(
            'app.current_org_id',
            ${ids.aijiaOrg},
            true
          )
        `;

        await tx`
          INSERT INTO knowledge_spaces (org_id, name)
          VALUES (${ids.shiguoOrg}, '自动化测试越权空间')
        `;

        // 如果执行到这里，说明 RLS 没有拦住插入。
        // 抛出错误也会让事务回滚，避免污染测试数据。
        throw new Error("RLS 没有阻止跨组织写入");
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toMatchObject({
      code: "42501",
    });
  });
});