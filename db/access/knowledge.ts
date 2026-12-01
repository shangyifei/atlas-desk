import { and, asc, desc, eq, isNull,sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";


import {
    chunks,
    documentVersions,
    documents,
    knowledgeSpaces,
} from "../schema";
import type { TenantTransaction } from "../tenant";

import { fuseRrf } from "@/lib/retrieval/rrf";

export interface SpaceRow {
    id: string;
    name: string;
    description: string | null;
}

export async function listKnowledgeSpaces(
    transaction: TenantTransaction,
    orgId: string,
): Promise<SpaceRow[]> {
    return transaction
        .select({
            id: knowledgeSpaces.id,
            name: knowledgeSpaces.name,
            description: knowledgeSpaces.description,
        })
        .from(knowledgeSpaces)
        .where(eq(knowledgeSpaces.orgId, orgId))
        .orderBy(asc(knowledgeSpaces.name));
}

export interface DocumentListRow {
    id: string;
    title: string;
    sourceType: (typeof documents.$inferSelect)["sourceType"];
    spaceId: string;
    createdAt: Date;
    latestVersion: {
        version: number;
        status: (typeof documentVersions.$inferSelect)["status"];
        chunkCount: number;
    } | null;
}

export async function listDocuments(
    transaction: TenantTransaction,
    orgId: string,
): Promise<DocumentListRow[]> {
    const documentRows = await transaction
        .select({
            id: documents.id,
            title: documents.title,
            sourceType: documents.sourceType,
            spaceId: documents.spaceId,
            createdAt: documents.createdAt,
        })
        .from(documents)
        .where(
            and(
                eq(documents.orgId, orgId),
                isNull(documents.deletedAt),
            ),
        )
        .orderBy(desc(documents.createdAt));

    if (documentRows.length === 0) {
        return [];
    }

    const versionRows = await transaction
        .select({
            documentId: documentVersions.documentId,
            version: documentVersions.version,
            status: documentVersions.status,
            chunkCount: documentVersions.chunkCount,
        })
        .from(documentVersions)
        .where(eq(documentVersions.orgId, orgId));

    return documentRows.map((document) => {
        const latest = versionRows
            .filter((version) => version.documentId === document.id)
            .sort((left, right) => right.version - left.version)[0];

        return {
            ...document,
            latestVersion: latest
                ? {
                    version: latest.version,
                    status: latest.status,
                    chunkCount: latest.chunkCount,
                }
                : null,
        };
    });
}

export interface ReadyChunkRow {
    id: string;
    chunkIndex: number;
    content: string;
    section: string | null;
    tokenCount: number;
}

/**
 * 只返回「版本状态为 ready」的 chunk。
 * 这是全项目唯一允许读取 chunk 正文的入口，以后向量检索也必须复用这个过滤。
 */
export async function listReadyChunks(
    transaction: TenantTransaction,
    orgId: string,
    documentId: string,
): Promise<ReadyChunkRow[]> {
    return transaction
        .select({
            id: chunks.id,
            chunkIndex: chunks.chunkIndex,
            content: chunks.content,
            section: chunks.section,
            tokenCount: chunks.tokenCount,
        })
        .from(chunks)
        .innerJoin(
            documentVersions,
            eq(chunks.documentVersionId, documentVersions.id),
        )
        .innerJoin(
            documents,
            eq(chunks.documentId, documents.id),
        )
        .where(
            and(
                eq(chunks.orgId, orgId),
                eq(chunks.documentId, documentId),
                eq(documentVersions.status, "ready"),
                isNull(documents.deletedAt),
            ),
        )
        .orderBy(asc(chunks.chunkIndex));
}


export interface DocumentDetail {
    id: string;
    title: string;
    spaceName: string;
    createdAt: Date;
    version: {
        id: string;
        version: number;
        status: (typeof documentVersions.$inferSelect)["status"];
        chunkCount: number;
        originalFilename: string;
        sizeBytes: number;
        checksum: string;
        errorMessage: string | null;
    } | null;
    chunks: ReadyChunkRow[];
}

export async function getDocumentDetail(
    transaction: TenantTransaction,
    orgId: string,
    documentId: string,
): Promise<DocumentDetail | null> {
    const [document] = await transaction
        .select({
            id: documents.id,
            title: documents.title,
            createdAt: documents.createdAt,
            spaceName: knowledgeSpaces.name,
        })
        .from(documents)
        .innerJoin(
            knowledgeSpaces,
            eq(documents.spaceId, knowledgeSpaces.id),
        )
        .where(
            and(
                eq(documents.id, documentId),
                eq(documents.orgId, orgId),
                isNull(documents.deletedAt),
            ),
        )
        .limit(1);

    if (!document) {
        return null;
    }

    const versions = await transaction
        .select({
            id: documentVersions.id,
            version: documentVersions.version,
            status: documentVersions.status,
            chunkCount: documentVersions.chunkCount,
            originalFilename: documentVersions.originalFilename,
            sizeBytes: documentVersions.sizeBytes,
            checksum: documentVersions.checksum,
            errorMessage: documentVersions.errorMessage,
        })
        .from(documentVersions)
        .where(eq(documentVersions.documentId, documentId))
        .orderBy(desc(documentVersions.version));

    const latest = versions[0] ?? null;

    // 管理视图：这里不做 ready 过滤，方便排查失败版本。
    // 检索视图必须走 listReadyChunks。
    const chunkRows = latest
        ? await transaction
            .select({
                id: chunks.id,
                chunkIndex: chunks.chunkIndex,
                content: chunks.content,
                section: chunks.section,
                tokenCount: chunks.tokenCount,
            })
            .from(chunks)
            .where(
                and(
                    eq(chunks.documentVersionId, latest.id),
                    eq(chunks.orgId, orgId),
                ),
            )
            .orderBy(asc(chunks.chunkIndex))
        : [];

    return {
        id: document.id,
        title: document.title,
        spaceName: document.spaceName,
        createdAt: document.createdAt,
        version: latest,
        chunks: chunkRows,
    };
}


export interface ChunkSearchResult {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  section: string | null;
  distance: number;
}

export interface SearchChunksOptions {
  limit?: number;
  documentId?: string;
}

/**
 * 向量检索：按余弦距离返回最近的 chunk。
 *
 * 四条硬性过滤，缺一不可：
 * 1. org_id            租户隔离（RLS 之外的第二道）
 * 2. version.status   只检索可用版本
 * 3. documents.deleted_at IS NULL  排除软删除
 * 4. embedding IS NOT NULL         排除未向量化的块
 */
export async function searchChunksByVector(
  transaction: TenantTransaction,
  orgId: string,
  queryVector: number[],
  options: SearchChunksOptions = {},
): Promise<ChunkSearchResult[]> {
  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new Error("queryVector 不能为空");
  }

  const limit = options.limit ?? 5;

  if (!Number.isInteger(limit) || limit <= 0 || limit > 100) {
    throw new Error("limit 必须是 1 到 100 之间的整数");
  }

  // pgvector 的文本格式：[0.1,0.2,...]
  const literal = `[${queryVector.join(",")}]`;

  const distanceExpr = sql<number>`${chunks.embedding} <=> ${literal}::halfvec(2048)`;

  const filters: SQL[] = [
    eq(chunks.orgId, orgId),
    eq(documentVersions.status, "ready"),
    isNull(documents.deletedAt),
    sql`${chunks.embedding} IS NOT NULL`,
  ];

  if (options.documentId) {
    filters.push(eq(chunks.documentId, options.documentId));
  }

  return transaction
    .select({
      id: chunks.id,
      documentId: chunks.documentId,
      documentTitle: documents.title,
      chunkIndex: chunks.chunkIndex,
      content: chunks.content,
      section: chunks.section,
      distance: distanceExpr,
    })
    .from(chunks)
    .innerJoin(
      documentVersions,
      eq(chunks.documentVersionId, documentVersions.id),
    )
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(and(...filters))
    .orderBy(distanceExpr)
    .limit(limit);
}

export interface ChunkKeywordResult {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  section: string | null;
  rank: number;
}

/**
 * 关键词检索（中文二元分组 + ts_rank）。
 *
 * 注意：content_tsv 是迁移里加的生成列，Drizzle schema 没有声明，
 * 所以这里用 "chunks"."content_tsv" 原生引用。
 */
export async function searchChunksByKeyword(
  transaction: TenantTransaction,
  orgId: string,
  query: string,
  options: SearchChunksOptions = {},
): Promise<ChunkKeywordResult[]> {
  const trimmed = query.trim();

  if (!trimmed) {
    return [];
  }

  const limit = options.limit ?? 5;

  if (!Number.isInteger(limit) || limit <= 0 || limit > 100) {
    throw new Error("limit 必须是 1 到 100 之间的整数");
  }

  const tsQuery = sql`atlas_tsquery(${trimmed})`;
  const rankExpr = sql<number>`ts_rank("chunks"."content_tsv", ${tsQuery})`;

  const filters: SQL[] = [
    eq(chunks.orgId, orgId),
    eq(documentVersions.status, "ready"),
    isNull(documents.deletedAt),
    sql`"chunks"."content_tsv" @@ ${tsQuery}`,
  ];

  if (options.documentId) {
    filters.push(eq(chunks.documentId, options.documentId));
  }

  return transaction
    .select({
      id: chunks.id,
      documentId: chunks.documentId,
      documentTitle: documents.title,
      chunkIndex: chunks.chunkIndex,
      content: chunks.content,
      section: chunks.section,
      rank: rankExpr,
    })
    .from(chunks)
    .innerJoin(
      documentVersions,
      eq(chunks.documentVersionId, documentVersions.id),
    )
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(and(...filters))
    .orderBy(desc(rankExpr))
    .limit(limit);
}

export interface HybridSearchResult {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  section: string | null;
  score: number;
  vectorRank: number | null;
  keywordRank: number | null;
  similarity: number | null;
  keywordScore: number | null;
}

export interface HybridSearchOptions {
  limit?: number;
  candidateLimit?: number;
}

/**
 * 混合检索：向量 + 关键词，用 RRF 融合。
 *
 * queryVector 传 null 时自动降级为纯关键词检索
 * （embedding 服务不可用时仍能工作）。
 */
export async function searchChunksHybrid(
  transaction: TenantTransaction,
  orgId: string,
  query: string,
  queryVector: number[] | null,
  options: HybridSearchOptions = {},
): Promise<HybridSearchResult[]> {
  const limit = options.limit ?? 5;
  const candidateLimit = options.candidateLimit ?? 20;

  const [vectorHits, keywordHits] = [
    queryVector && queryVector.length > 0
      ? await searchChunksByVector(
          transaction,
          orgId,
          queryVector,
          { limit: candidateLimit },
        )
      : [],
    await searchChunksByKeyword(transaction, orgId, query, {
      limit: candidateLimit,
    }),
  ];

  const fused = fuseRrf(
    vectorHits.map((hit) => hit.id),
    keywordHits.map((hit) => hit.id),
    { limit },
  );

  const byId = new Map<
    string,
    {
      id: string;
      documentId: string;
      documentTitle: string;
      chunkIndex: number;
      content: string;
      section: string | null;
      similarity: number | null;
      keywordScore: number | null;
    }
  >();

  for (const hit of vectorHits) {
    byId.set(hit.id, {
      id: hit.id,
      documentId: hit.documentId,
      documentTitle: hit.documentTitle,
      chunkIndex: hit.chunkIndex,
      content: hit.content,
      section: hit.section,
      similarity: 1 - Number(hit.distance),
      keywordScore: null,
    });
  }

  for (const hit of keywordHits) {
    const existing = byId.get(hit.id);

    if (existing) {
      existing.keywordScore = Number(hit.rank);
      continue;
    }

    byId.set(hit.id, {
      id: hit.id,
      documentId: hit.documentId,
      documentTitle: hit.documentTitle,
      chunkIndex: hit.chunkIndex,
      content: hit.content,
      section: hit.section,
      similarity: null,
      keywordScore: Number(hit.rank),
    });
  }

  return fused.flatMap((rank) => {
    const row = byId.get(rank.id);

    if (!row) {
      return [];
    }

    return [
      {
        ...row,
        score: rank.score,
        vectorRank: rank.vectorRank,
        keywordRank: rank.keywordRank,
      },
    ];
  });
}

