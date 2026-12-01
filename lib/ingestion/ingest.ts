import { createHash } from "node:crypto";

import { and, eq } from "drizzle-orm";

import {
    chunks,
    documentVersions,
    documents,
    ingestionJobs,
    knowledgeSpaces,
} from "@/db/schema";
import { withTenantTransaction } from "@/db/tenant";

import { chunkMarkdown, normalizeMarkdown } from "./markdown";

export interface IngestMarkdownInput {
    orgId: string;
    spaceId: string;
    userId: string;
    markdown: string;
    title: string;
    originalFilename: string;
    mimeType?: string;
    sizeBytes?: number;
}

export type IngestResult =
    | {
        status: "created";
        documentId: string;
        versionId: string;
        chunkCount: number;
    }
    | { status: "duplicate" }
    | { status: "empty" }
    | { status: "space-not-found" };

function sha256(content: string): string {
    return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Drizzle 会把底层驱动错误包在 cause 里，这里逐层找 PostgreSQL 错误码。
 */
function isUniqueViolation(error: unknown): boolean {
    let current: unknown = error;

    for (let depth = 0; depth < 5; depth++) {
        if (typeof current !== "object" || current === null) {
            return false;
        }

        if ("code" in current && current.code === "23505") {
            return true;
        }

        current = "cause" in current ? current.cause : undefined;
    }

    return false;
}

/**
 * 同步摄取一份 Markdown。
 *
 * 顺序很重要：
 * 1. 先在内存里校验、切块 —— 失败时不产生任何数据库记录
 * 2. 再用一个事务写入 文档 + 版本 + 任务 + chunks —— 要么全成，要么全滚
 */
export async function ingestMarkdown(
    input: IngestMarkdownInput,
): Promise<IngestResult> {
    const normalized = normalizeMarkdown(input.markdown);

    if (normalized.trim().length === 0) {
        return { status: "empty" };
    }

    const chunkList = chunkMarkdown(normalized);

    if (chunkList.length === 0) {
        return { status: "empty" };
    }

    const checksum = sha256(normalized);
    const sizeBytes =
        input.sizeBytes ?? Buffer.byteLength(input.markdown, "utf8");

    try {
        return await withTenantTransaction<IngestResult>(
            {
                userId: input.userId,
                orgId: input.orgId,
            },
            async (transaction) => {
                // 先查一次，给出友好结果；真正的并发兜底靠唯一索引。
                const [existing] = await transaction
                    .select({
                        documentId: documentVersions.documentId,
                    })
                    .from(documentVersions)
                    .where(
                        and(
                            eq(documentVersions.orgId, input.orgId),
                            eq(documentVersions.checksum, checksum),
                        ),
                    )
                    .limit(1);

                if (existing) {
                    return { status: "duplicate" };
                }

                // 校验空间确实属于当前组织。
                // 复合外键也能拦住，但那样只会抛一个难读的 23503 错误。
                const [space] = await transaction
                    .select({ id: knowledgeSpaces.id })
                    .from(knowledgeSpaces)
                    .where(
                        and(
                            eq(knowledgeSpaces.id, input.spaceId),
                            eq(knowledgeSpaces.orgId, input.orgId),
                        ),
                    )
                    .limit(1);

                if (!space) {
                    return { status: "space-not-found" };
                }

                const [document] = await transaction
                    .insert(documents)
                    .values({
                        orgId: input.orgId,
                        spaceId: input.spaceId,
                        title: input.title,
                        sourceType: "markdown",
                        createdBy: input.userId,
                    })
                    .returning({ id: documents.id });

                if (!document) {
                    throw new Error("创建文档失败：没有返回文档 ID");
                }

                const [version] = await transaction
                    .insert(documentVersions)
                    .values({
                        orgId: input.orgId,
                        documentId: document.id,
                        version: 1,
                        status: "ready",
                        checksum,
                        originalFilename: input.originalFilename,
                        mimeType: input.mimeType ?? "text/markdown",
                        // 第一版原文存在 extracted_text 里，接对象存储时替换成真实路径。
                        storageKey: `inline:${checksum}`,
                        sizeBytes,
                        extractedText: normalized,
                        chunkCount: chunkList.length,
                        createdBy: input.userId,
                    })
                    .returning({ id: documentVersions.id });

                if (!version) {
                    throw new Error("创建文档版本失败：没有返回版本 ID");
                }

                const now = new Date();

                await transaction.insert(ingestionJobs).values({
                    orgId: input.orgId,
                    documentId: document.id,
                    documentVersionId: version.id,
                    status: "succeeded",
                    stage: "complete",
                    attempts: 1,
                    idempotencyKey: `${version.id}:inline-v1`,
                    startedAt: now,
                    completedAt: now,
                });

                await transaction.insert(chunks).values(
                    chunkList.map((chunk) => ({
                        orgId: input.orgId,
                        documentId: document.id,
                        documentVersionId: version.id,
                        chunkIndex: chunk.index,
                        content: chunk.content,
                        contentHash: sha256(chunk.content),
                        tokenCount: chunk.tokenCount,
                        section: chunk.section,
                        metadata: {
                            charStart: chunk.charStart,
                            charEnd: chunk.charEnd,
                        },
                    })),
                );

                return {
                    status: "created",
                    documentId: document.id,
                    versionId: version.id,
                    chunkCount: chunkList.length,
                };
            },
        );
    } catch (error) {
        // 并发上传同一份文件时，唯一索引 (org_id, checksum) 会先撞上。
        if (isUniqueViolation(error)) {
            return { status: "duplicate" };
        }

        throw error;
    }
}