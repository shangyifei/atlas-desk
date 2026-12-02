import { createHash } from "node:crypto";

import { and, eq } from "drizzle-orm";

import {
  chunks,
  documentVersions,
  documents,
  ingestionJobs,
  knowledgeSpaces,
} from "../../db/schema";
import { withTenantTransaction } from "../../db/tenant";
import { embedTexts } from "../ai/embedding";
import { chunkMarkdown, normalizeMarkdown } from "./markdown";

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

// ───────────────────────────────────────────
// 第一部分：上传时调用，只建记录，不做处理
// ───────────────────────────────────────────

export interface CreatePendingInput {
  orgId: string;
  userId: string;
  spaceId: string;
  title: string;
  originalFilename: string;
  mimeType?: string;
  sizeBytes?: number;
  markdown: string;
}

export type CreatePendingResult =
  | { status: "queued"; documentId: string; versionId: string }
  | { status: "duplicate" }
  | { status: "empty" }
  | { status: "space-not-found" };

export async function createPendingIngestion(
  input: CreatePendingInput,
): Promise<CreatePendingResult> {
  const normalized = normalizeMarkdown(input.markdown);

  if (!normalized.trim()) {
    return { status: "empty" };
  }

  const checksum = sha256(normalized);

  return withTenantTransaction(
    { userId: input.userId, orgId: input.orgId },
    async (transaction) => {
      // 去重
      const [existing] = await transaction
        .select({ documentId: documentVersions.documentId })
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.orgId, input.orgId),
            eq(documentVersions.checksum, checksum),
          ),
        )
        .limit(1);

      if (existing) {
        return { status: "duplicate" as const };
      }

      // 校验空间归属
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
        return { status: "space-not-found" as const };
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
        throw new Error("创建文档失败：没有返回 id");
      }

      const [version] = await transaction
        .insert(documentVersions)
        .values({
          orgId: input.orgId,
          documentId: document.id,
          version: 1,
          // 关键：这里是 pending，不是 ready
          status: "pending",
          checksum,
          originalFilename: input.originalFilename,
          mimeType: input.mimeType ?? "text/markdown",
          storageKey: `inline:${checksum}`,
          sizeBytes:
            input.sizeBytes ??
            Buffer.byteLength(input.markdown, "utf8"),
          // 文本先存这里，worker 从库里读，不塞进 Redis
          extractedText: normalized,
          chunkCount: 0,
          createdBy: input.userId,
        })
        .returning({ id: documentVersions.id });

      if (!version) {
        throw new Error("创建文档版本失败：没有返回 id");
      }

      await transaction.insert(ingestionJobs).values({
        orgId: input.orgId,
        documentId: document.id,
        documentVersionId: version.id,
        status: "queued",
        stage: "parse",
        attempts: 0,
        idempotencyKey: `${version.id}:async-v1`,
      });

      return {
        status: "queued" as const,
        documentId: document.id,
        versionId: version.id,
      };
    },
  );
}

// ───────────────────────────────────────────
// 第二部分：worker 调用，做真正的处理
// ───────────────────────────────────────────

export interface ProcessInput {
  orgId: string;
  userId: string;
  documentId: string;
  documentVersionId: string;
  attempt: number;
}

export interface ProcessResult {
  chunkCount: number;
}

export async function processIngestionJob(
  input: ProcessInput,
): Promise<ProcessResult> {
  const context = { userId: input.userId, orgId: input.orgId };

  try {
    // ① 标记处理中
    await withTenantTransaction(context, async (transaction) => {
      await transaction
        .update(documentVersions)
        .set({ status: "processing", errorMessage: null })
        .where(
          and(
            eq(documentVersions.id, input.documentVersionId),
            eq(documentVersions.orgId, input.orgId),
          ),
        );

      await transaction
        .update(ingestionJobs)
        .set({
          status: "running",
          stage: "chunk",
          attempts: input.attempt,
          startedAt: new Date(),
          errorMessage: null,
        })
        .where(
          and(
            eq(
              ingestionJobs.documentVersionId,
              input.documentVersionId,
            ),
            eq(ingestionJobs.orgId, input.orgId),
          ),
        );
    });

    // ② 读原始文本
    const version = await withTenantTransaction(
      context,
      async (transaction) => {
        const [row] = await transaction
          .select({ text: documentVersions.extractedText })
          .from(documentVersions)
          .where(
            and(
              eq(documentVersions.id, input.documentVersionId),
              eq(documentVersions.orgId, input.orgId),
            ),
          )
          .limit(1);

        return row;
      },
    );

    if (!version?.text?.trim()) {
      throw new Error("文档没有可处理的文本");
    }

    // ③ 切块
    const chunkList = chunkMarkdown(version.text);

    if (chunkList.length === 0) {
      throw new Error("切块结果为空");
    }

    // ④ 向量化（事务外，网络请求）
    const vectors = await embedTexts(
      chunkList.map((chunk) => chunk.content),
    );

    if (vectors.length !== chunkList.length) {
      throw new Error(
        `向量数量不匹配：${vectors.length} vs ${chunkList.length}`,
      );
    }

    // ⑤ 写库（一个事务）
    await withTenantTransaction(context, async (transaction) => {
      // 幂等：重试时先清掉上一轮的 chunk
      await transaction
        .delete(chunks)
        .where(
          and(
            eq(chunks.documentVersionId, input.documentVersionId),
            eq(chunks.orgId, input.orgId),
          ),
        );

      await transaction.insert(chunks).values(
        chunkList.map((chunk, index) => ({
          orgId: input.orgId,
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
          chunkIndex: chunk.index,
          content: chunk.content,
          contentHash: sha256(chunk.content),
          tokenCount: chunk.tokenCount,
          section: chunk.section,
          metadata: {
            charStart: chunk.charStart,
            charEnd: chunk.charEnd,
          },
          embedding: vectors[index],
        })),
      );

      await transaction
        .update(documentVersions)
        .set({
          status: "ready",
          chunkCount: chunkList.length,
          errorMessage: null,
        })
        .where(
          and(
            eq(documentVersions.id, input.documentVersionId),
            eq(documentVersions.orgId, input.orgId),
          ),
        );

      await transaction
        .update(ingestionJobs)
        .set({
          status: "succeeded",
          stage: "complete",
          attempts: input.attempt,
          completedAt: new Date(),
          errorMessage: null,
        })
        .where(
          and(
            eq(
              ingestionJobs.documentVersionId,
              input.documentVersionId,
            ),
            eq(ingestionJobs.orgId, input.orgId),
          ),
        );
    });

    return { chunkCount: chunkList.length };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "未知错误";

    // 记录失败状态，然后抛出去让 BullMQ 重试
    await withTenantTransaction(context, async (transaction) => {
      await transaction
        .update(documentVersions)
        .set({ status: "failed", errorMessage: message })
        .where(
          and(
            eq(documentVersions.id, input.documentVersionId),
            eq(documentVersions.orgId, input.orgId),
          ),
        );

      await transaction
        .update(ingestionJobs)
        .set({
          status: "failed",
          attempts: input.attempt,
          errorMessage: message,
          completedAt: new Date(),
        })
        .where(
          and(
            eq(
              ingestionJobs.documentVersionId,
              input.documentVersionId,
            ),
            eq(ingestionJobs.orgId, input.orgId),
          ),
        );
    }).catch((updateError) => {
      console.error("[ingestion] 写入失败状态时出错", updateError);
    });

    throw error;
  }
}