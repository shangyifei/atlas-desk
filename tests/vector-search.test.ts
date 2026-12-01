import "dotenv/config";

import { afterAll, describe, expect, it } from "vitest";

import { searchChunksByVector,searchChunksByKeyword } from "../db/access/knowledge";
import { dbClient } from "../db/client";
import { withTenantTransaction } from "../db/tenant";
import { embedText } from "../lib/ai/embedding";

const ids = {
  aijiaOrg: "00000000-0000-4000-8000-000000000001",
  shiguoOrg: "00000000-0000-4000-8000-000000000002",
  shangyifei: "10000000-0000-4000-8000-000000000001",
} as const;

const aijiaContext = {
  userId: ids.shangyifei,
  orgId: ids.aijiaOrg,
};

// 没有配置 embedding 时跳过，避免外部依赖导致测试失败。
const hasEmbeddingConfig = Boolean(
  process.env.EMBEDDING_API_KEY &&
    process.env.EMBEDDING_BASE_URL &&
    process.env.EMBEDDING_MODEL,
);

afterAll(async () => {
  await dbClient.end({ timeout: 5 });
});

describe("向量检索", () => {
  it.skipIf(!hasEmbeddingConfig)(
    "查询配额问题能召回配额相关片段",
    async () => {
      const queryVector = await embedText("企业版每月可以问多少次？");

      const results = await withTenantTransaction(
        aijiaContext,
        (transaction) =>
          searchChunksByVector(
            transaction,
            ids.aijiaOrg,
            queryVector,
            { limit: 5 },
          ),
      );

      expect(results.length).toBeGreaterThan(0);

      const joined = results
        .map((result) => result.content)
        .join("\n");

      expect(joined).toMatch(/10,000|配额/);
    },
  );

  it.skipIf(!hasEmbeddingConfig)(
    "爱伽的检索结果不含拾果内容",
    async () => {
      const queryVector = await embedText("私有化部署");

      const results = await withTenantTransaction(
        aijiaContext,
        (transaction) =>
          searchChunksByVector(
            transaction,
            ids.aijiaOrg,
            queryVector,
            { limit: 10 },
          ),
      );

      expect(results.length).toBeGreaterThan(0);

      for (const result of results) {
        expect(result.content).not.toContain("拾果");
      }
    },
  );

  it.skipIf(!hasEmbeddingConfig)(
    "在拾果组织能召回私有部署片段",
    async () => {
      const queryVector = await embedText("支持私有部署吗");

      const results = await withTenantTransaction(
        {
          userId: ids.shangyifei,
          orgId: ids.shiguoOrg,
        },
        (transaction) =>
          searchChunksByVector(
            transaction,
            ids.shiguoOrg,
            queryVector,
            { limit: 5 },
          ),
      );

      expect(results.length).toBeGreaterThan(0);
      expect(results[0]?.content).toContain("私有化部署");
    },
  );
});

  it("关键词检索能命中「配额」", async () => {
    const results = await withTenantTransaction(
      aijiaContext,
      (transaction) =>
        searchChunksByKeyword(
          transaction,
          ids.aijiaOrg,
          "配额",
          { limit: 5 },
        ),
    );

    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.content).toContain("配额");
  });

  it("关键词检索能命中「私有部署」", async () => {
    const results = await withTenantTransaction(
      {
        userId: ids.shangyifei,
        orgId: ids.shiguoOrg,
      },
      (transaction) =>
        searchChunksByKeyword(
          transaction,
          ids.shiguoOrg,
          "私有部署",
          { limit: 5 },
        ),
    );

    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.content).toContain("私有化部署");
  });

  it("关键词检索不会跨租户", async () => {
    const results = await withTenantTransaction(
      aijiaContext,
      (transaction) =>
        searchChunksByKeyword(
          transaction,
          ids.aijiaOrg,
          "私有部署",
          { limit: 10 },
        ),
    );

    for (const result of results) {
      expect(result.content).not.toContain("拾果");
    }
  });