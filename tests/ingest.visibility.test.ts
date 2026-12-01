import "dotenv/config";

import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { listReadyChunks } from "../db/access/knowledge";
import { dbClient } from "../db/client";
import {
    documents,
    documentVersions,
} from "../db/schema";
import { withTenantTransaction } from "../db/tenant";
import { ingestMarkdown } from "../lib/ingestion/ingest";

const ids = {
    aijiaOrg: "00000000-0000-4000-8000-000000000001",
    aijiaProduct: "30000000-0000-4000-8000-000000000001",
    shangyifei: "10000000-0000-4000-8000-000000000001",
} as const;

const context = {
    userId: ids.shangyifei,
    orgId: ids.aijiaOrg,
};

const marker = `visibility-${Date.now()}`;

afterAll(async () => {
    await dbClient.end({ timeout: 5 });
});

describe("版本状态与检索可见性", () => {
    it("版本变成 failed 后，chunk 仍然存在但查询返回空", async () => {
        const result = await ingestMarkdown({
            orgId: ids.aijiaOrg,
            spaceId: ids.aijiaProduct,
            userId: ids.shangyifei,
            markdown: `# 可见性测试\n\n${marker} 第一段。\n\n## 第二节\n\n${marker} 第二段。`,
            title: "可见性测试文档",
            originalFilename: `${marker}.md`,
        });

        expect(result.status).toBe("created");

        if (result.status !== "created") {
            throw new Error("摄取应当成功");
        }

        try {
            const before = await withTenantTransaction(
                context,
                (transaction) =>
                    listReadyChunks(
                        transaction,
                        ids.aijiaOrg,
                        result.documentId,
                    ),
            );

            expect(before.length).toBeGreaterThan(0);

            await withTenantTransaction(context, async (transaction) => {
                await transaction
                    .update(documentVersions)
                    .set({ status: "failed" })
                    .where(eq(documentVersions.id, result.versionId));
            });

            const after = await withTenantTransaction(
                context,
                (transaction) =>
                    listReadyChunks(
                        transaction,
                        ids.aijiaOrg,
                        result.documentId,
                    ),
            );

            expect(after).toHaveLength(0);
        } finally {
            await withTenantTransaction(context, async (transaction) => {
                await transaction
                    .delete(documents)
                    .where(eq(documents.id, result.documentId));
            });
        }
    });
    it("文档软删除后，chunk 仍然存在但查询返回空", async () => {
        const result = await ingestMarkdown({
            orgId: ids.aijiaOrg,
            spaceId: ids.aijiaProduct,
            userId: ids.shangyifei,
            markdown: `# 软删除测试\n\n${marker}-del 内容。`,
            title: "软删除测试文档",
            originalFilename: `${marker}-del.md`,
        });

        expect(result.status).toBe("created");

        if (result.status !== "created") {
            throw new Error("摄取应当成功");
        }

        try {
            const before = await withTenantTransaction(
                context,
                (transaction) =>
                    listReadyChunks(
                        transaction,
                        ids.aijiaOrg,
                        result.documentId,
                    ),
            );

            expect(before.length).toBeGreaterThan(0);

            await withTenantTransaction(context, async (transaction) => {
                await transaction
                    .update(documents)
                    .set({ deletedAt: new Date() })
                    .where(eq(documents.id, result.documentId));
            });

            const after = await withTenantTransaction(
                context,
                (transaction) =>
                    listReadyChunks(
                        transaction,
                        ids.aijiaOrg,
                        result.documentId,
                    ),
            );

            expect(after).toHaveLength(0);
        } finally {
            await withTenantTransaction(context, async (transaction) => {
                await transaction
                    .delete(documents)
                    .where(eq(documents.id, result.documentId));
            });
        }
    });
});