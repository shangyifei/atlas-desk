import "dotenv/config";

import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { dbClient } from "../db/client";
import {
  chunks,
  documents,
  documentVersions,
  ingestionJobs,
} from "../db/schema";
import {
  TenantAccessError,
  withTenantTransaction,
} from "../db/tenant";
import { ingestMarkdown } from "../lib/ingestion/ingest";

const ids = {
  aijiaOrg: "00000000-0000-4000-8000-000000000001",
  aijiaProduct: "30000000-0000-4000-8000-000000000001",
  shangyifei: "10000000-0000-4000-8000-000000000001",
  lisi: "10000000-0000-4000-8000-000000000003",
} as const;

const marker = `ingest-${Date.now()}`;

const markdown = `# 上传测试

${marker} 第一段，用于验证摄取链路。

## 第二节

${marker} 第二段内容。`;

const baseInput = {
  orgId: ids.aijiaOrg,
  spaceId: ids.aijiaProduct,
  userId: ids.shangyifei,
  markdown,
  title: "上传测试文档",
  originalFilename: `${marker}.md`,
};

let createdDocumentId: string | null = null;

afterAll(async () => {
  if (createdDocumentId) {
    const documentId = createdDocumentId;

    try {
      await withTenantTransaction(
        {
          userId: ids.shangyifei,
          orgId: ids.aijiaOrg,
        },
        async (transaction) => {
          await transaction
            .delete(documents)
            .where(eq(documents.id, documentId));
        },
      );
    } catch (error) {
      console.error("清理测试文档失败", error);
    }
  }

  await dbClient.end({ timeout: 5 });
});

describe("Markdown 摄取链路", () => {
  it("首次上传写入文档、版本、任务和 chunks", async () => {
    const result = await ingestMarkdown(baseInput);

    expect(result.status).toBe("created");

    if (result.status !== "created") {
      throw new Error("首次上传应当创建成功");
    }

    createdDocumentId = result.documentId;
    expect(result.chunkCount).toBeGreaterThan(0);

    const snapshot = await withTenantTransaction(
      {
        userId: ids.shangyifei,
        orgId: ids.aijiaOrg,
      },
      async (transaction) => {
        const [version] = await transaction
          .select({
            status: documentVersions.status,
            chunkCount: documentVersions.chunkCount,
          })
          .from(documentVersions)
          .where(
            eq(documentVersions.id, result.versionId),
          );

        const [job] = await transaction
          .select({
            status: ingestionJobs.status,
            stage: ingestionJobs.stage,
          })
          .from(ingestionJobs)
          .where(
            eq(
              ingestionJobs.documentVersionId,
              result.versionId,
            ),
          );

        const chunkRows = await transaction
          .select({ id: chunks.id })
          .from(chunks)
          .where(
            eq(chunks.documentVersionId, result.versionId),
          );

        return { version, job, chunks: chunkRows };
      },
    );

    expect(snapshot.version?.status).toBe("ready");
    expect(snapshot.version?.chunkCount).toBe(
      result.chunkCount,
    );
    expect(snapshot.job?.status).toBe("succeeded");
    expect(snapshot.job?.stage).toBe("complete");
    expect(snapshot.chunks).toHaveLength(result.chunkCount);
  });

  it("相同内容再次上传返回 duplicate，不会重复切块", async () => {
    const result = await ingestMarkdown(baseInput);

    expect(result.status).toBe("duplicate");
  });

  it("空内容不写库", async () => {
    const result = await ingestMarkdown({
      ...baseInput,
      markdown: "   \n\n\t  ",
      originalFilename: "empty.md",
    });

    expect(result.status).toBe("empty");
  });

  it("非成员不能往该组织摄取", async () => {
    await expect(
      ingestMarkdown({
        ...baseInput,
        userId: ids.lisi,
        markdown: `${marker} 越权内容。`,
      }),
    ).rejects.toBeInstanceOf(TenantAccessError);
  });
});