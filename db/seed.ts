import "dotenv/config";

import { createHash } from "node:crypto";

import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import {
    chunks,
    documentVersions,
    documents,
    ingestionJobs,
    knowledgeSpaces,
    memberships,
    organizations,
    users,
} from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("缺少 DATABASE_URL，请检查 .env");
}

const client = postgres(databaseUrl, {
    max: 1,
});

const db = drizzle(client);

const ids = {
    aijiaOrg: "00000000-0000-4000-8000-000000000001",
    shiguoOrg: "00000000-0000-4000-8000-000000000002",

    shangyifei: "10000000-0000-4000-8000-000000000001",
    zhangsan: "10000000-0000-4000-8000-000000000002",
    lisi: "10000000-0000-4000-8000-000000000003",

    shangyifeiAijia: "20000000-0000-4000-8000-000000000001",
    shangyifeiShiguo: "20000000-0000-4000-8000-000000000002",
    zhangsanAijia: "20000000-0000-4000-8000-000000000003",
    lisiShiguo: "20000000-0000-4000-8000-000000000004",

    aijiaProduct: "30000000-0000-4000-8000-000000000001",
    aijiaSop: "30000000-0000-4000-8000-000000000002",
    shiguoFaq: "30000000-0000-4000-8000-000000000003",

    aijiaDoc: "40000000-0000-4000-8000-000000000001",
    shiguoDoc: "40000000-0000-4000-8000-000000000002",

    aijiaDocV1: "50000000-0000-4000-8000-000000000001",
    shiguoDocV1: "50000000-0000-4000-8000-000000000002",

    aijiaJob: "60000000-0000-4000-8000-000000000001",
    shiguoJob: "60000000-0000-4000-8000-000000000002",

    aijiaChunk1: "70000000-0000-4000-8000-000000000001",
    aijiaChunk2: "70000000-0000-4000-8000-000000000002",
    shiguoChunk1: "70000000-0000-4000-8000-000000000003",
} as const;

async function seed() {
    const demoPasswordHash = await hash("12345678", 12);
    const aijiaMarkdown = `# 爱伽健康客服知识库说明

爱伽健康企业版默认包含每月 10,000 次智能问答。
超出配额后，组织管理员可以申请扩容。

客服查询客户资料时必须遵守最小权限原则。
所有客户健康信息只允许在所属组织内部访问。`;

    const shiguoMarkdown = `# 拾果健康私有部署 FAQ

拾果健康企业版支持私有化部署。
知识库内容默认不会发送到外部公共模型。

管理员可以在管理后台查看成员、文档和问答用量。`;

    const checksum = (content: string) =>
        createHash("sha256").update(content).digest("hex");

    const succeededAt = new Date("2026-11-25T08:00:00.000Z");
    await db.transaction(async (tx) => {
        await tx
            .insert(organizations)
            .values([
                {
                    id: ids.aijiaOrg,
                    name: "爱伽健康",
                    slug: "aijia",
                },
                {
                    id: ids.shiguoOrg,
                    name: "拾果健康",
                    slug: "shiguo",
                },
            ])
            .onConflictDoUpdate({
                target: organizations.id,
                set: {
                    name: sql`excluded.name`,
                    slug: sql`excluded.slug`,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(users)
            .values([
                {
                    id: ids.shangyifei,
                    email: "shangyifei@example.com",
                    name: "商一飞",
                    passwordHash: demoPasswordHash,
                },
                {
                    id: ids.zhangsan,
                    email: "zhangsan@example.com",
                    name: "张三",
                    passwordHash: demoPasswordHash,
                },
                {
                    id: ids.lisi,
                    email: "lisi@example.com",
                    name: "李四",
                    passwordHash: demoPasswordHash,
                },
            ])
            .onConflictDoUpdate({
                target: users.id,
                set: {
                    email: sql`excluded.email`,
                    name: sql`excluded.name`,
                    passwordHash: sql`excluded.password_hash`,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(memberships)
            .values([
                {
                    id: ids.shangyifeiAijia,
                    orgId: ids.aijiaOrg,
                    userId: ids.shangyifei,
                    role: "org_admin",
                },
                {
                    id: ids.shangyifeiShiguo,
                    orgId: ids.shiguoOrg,
                    userId: ids.shangyifei,
                    role: "support_agent",
                },
                {
                    id: ids.zhangsanAijia,
                    orgId: ids.aijiaOrg,
                    userId: ids.zhangsan,
                    role: "support_agent",
                },
                {
                    id: ids.lisiShiguo,
                    orgId: ids.shiguoOrg,
                    userId: ids.lisi,
                    role: "knowledge_admin",
                },
            ])
            .onConflictDoUpdate({
                target: memberships.id,
                set: {
                    role: sql`excluded.role`,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(knowledgeSpaces)
            .values([
                {
                    id: ids.aijiaProduct,
                    orgId: ids.aijiaOrg,
                    name: "产品文档",
                    description: "爱伽健康 产品的功能说明和版本信息",
                    visibility: "organization",
                },
                {
                    id: ids.aijiaSop,
                    orgId: ids.aijiaOrg,
                    name: "内部 SOP",
                    description: "仅供 爱伽健康 内部人员访问",
                    visibility: "restricted",
                },
                {
                    id: ids.shiguoFaq,
                    orgId: ids.shiguoOrg,
                    name: "企业版 FAQ",
                    description: "拾果健康 企业版常见问题",
                    visibility: "organization",
                },
            ])
            .onConflictDoUpdate({
                target: knowledgeSpaces.id,
                set: {
                    name: sql`excluded.name`,
                    description: sql`excluded.description`,
                    visibility: sql`excluded.visibility`,
                    updatedAt: new Date(),
                },
            });
        await tx
            .insert(documents)
            .values([
                {
                    id: ids.aijiaDoc,
                    orgId: ids.aijiaOrg,
                    spaceId: ids.aijiaProduct,
                    title: "爱伽健康客服知识库说明",
                    sourceType: "markdown",
                    createdBy: ids.shangyifei,
                },
                {
                    id: ids.shiguoDoc,
                    orgId: ids.shiguoOrg,
                    spaceId: ids.shiguoFaq,
                    title: "拾果健康私有部署 FAQ",
                    sourceType: "markdown",
                    createdBy: ids.lisi,
                },
            ])
            .onConflictDoUpdate({
                target: documents.id,
                set: {
                    title: sql`excluded.title`,
                    sourceType: sql`excluded.source_type`,
                    deletedAt: null,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(documentVersions)
            .values([
                {
                    id: ids.aijiaDocV1,
                    orgId: ids.aijiaOrg,
                    documentId: ids.aijiaDoc,
                    version: 1,
                    status: "ready",
                    checksum: checksum(aijiaMarkdown),
                    originalFilename: "aijia-customer-kb.md",
                    mimeType: "text/markdown",
                    storageKey: "seed://aijia/customer-kb.md",
                    sizeBytes: Buffer.byteLength(aijiaMarkdown, "utf8"),
                    extractedText: aijiaMarkdown,
                    chunkCount: 2,
                    createdBy: ids.shangyifei,
                },
                {
                    id: ids.shiguoDocV1,
                    orgId: ids.shiguoOrg,
                    documentId: ids.shiguoDoc,
                    version: 1,
                    status: "ready",
                    checksum: checksum(shiguoMarkdown),
                    originalFilename: "shiguo-private-deploy.md",
                    mimeType: "text/markdown",
                    storageKey: "seed://shiguo/private-deploy.md",
                    sizeBytes: Buffer.byteLength(shiguoMarkdown, "utf8"),
                    extractedText: shiguoMarkdown,
                    chunkCount: 1,
                    createdBy: ids.lisi,
                },
            ])
            .onConflictDoUpdate({
                target: documentVersions.id,
                set: {
                    status: sql`excluded.status`,
                    checksum: sql`excluded.checksum`,
                    extractedText: sql`excluded.extracted_text`,
                    chunkCount: sql`excluded.chunk_count`,
                    errorMessage: null,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(ingestionJobs)
            .values([
                {
                    id: ids.aijiaJob,
                    orgId: ids.aijiaOrg,
                    documentId: ids.aijiaDoc,
                    documentVersionId: ids.aijiaDocV1,
                    status: "succeeded",
                    stage: "complete",
                    attempts: 1,
                    idempotencyKey: `${ids.aijiaDocV1}:seed-v1`,
                    startedAt: succeededAt,
                    completedAt: succeededAt,
                },
                {
                    id: ids.shiguoJob,
                    orgId: ids.shiguoOrg,
                    documentId: ids.shiguoDoc,
                    documentVersionId: ids.shiguoDocV1,
                    status: "succeeded",
                    stage: "complete",
                    attempts: 1,
                    idempotencyKey: `${ids.shiguoDocV1}:seed-v1`,
                    startedAt: succeededAt,
                    completedAt: succeededAt,
                },
            ])
            .onConflictDoUpdate({
                target: ingestionJobs.id,
                set: {
                    status: sql`excluded.status`,
                    stage: sql`excluded.stage`,
                    attempts: sql`excluded.attempts`,
                    errorMessage: null,
                    startedAt: sql`excluded.started_at`,
                    completedAt: sql`excluded.completed_at`,
                    updatedAt: new Date(),
                },
            });

        await tx
            .insert(chunks)
            .values([
                {
                    id: ids.aijiaChunk1,
                    orgId: ids.aijiaOrg,
                    documentId: ids.aijiaDoc,
                    documentVersionId: ids.aijiaDocV1,
                    chunkIndex: 0,
                    content:
                        "爱伽健康企业版默认包含每月 10,000 次智能问答。超出配额后，组织管理员可以申请扩容。",
                    contentHash: checksum(
                        "爱伽健康企业版默认包含每月 10,000 次智能问答。超出配额后，组织管理员可以申请扩容。",
                    ),
                    tokenCount: 45,
                    section: "产品配额",
                    metadata: {
                        seed: true,
                    },
                },
                {
                    id: ids.aijiaChunk2,
                    orgId: ids.aijiaOrg,
                    documentId: ids.aijiaDoc,
                    documentVersionId: ids.aijiaDocV1,
                    chunkIndex: 1,
                    content:
                        "客服查询客户资料时必须遵守最小权限原则。所有客户健康信息只允许在所属组织内部访问。",
                    contentHash: checksum(
                        "客服查询客户资料时必须遵守最小权限原则。所有客户健康信息只允许在所属组织内部访问。",
                    ),
                    tokenCount: 38,
                    section: "数据安全",
                    metadata: {
                        seed: true,
                    },
                },
                {
                    id: ids.shiguoChunk1,
                    orgId: ids.shiguoOrg,
                    documentId: ids.shiguoDoc,
                    documentVersionId: ids.shiguoDocV1,
                    chunkIndex: 0,
                    content:
                        "拾果健康企业版支持私有化部署。知识库内容默认不会发送到外部公共模型。",
                    contentHash: checksum(
                        "拾果健康企业版支持私有化部署。知识库内容默认不会发送到外部公共模型。",
                    ),
                    tokenCount: 34,
                    section: "私有部署",
                    metadata: {
                        seed: true,
                    },
                },
            ])
            .onConflictDoUpdate({
                target: chunks.id,
                set: {
                    content: sql`excluded.content`,
                    contentHash: sql`excluded.content_hash`,
                    tokenCount: sql`excluded.token_count`,
                    section: sql`excluded.section`,
                    metadata: sql`excluded.metadata`,
                },
            });
    });

    const organizationRows = await db
        .select({
            id: organizations.id,
            name: organizations.name,
            slug: organizations.slug,
        })
        .from(organizations);

    const membershipRows = await db
        .select({
            email: users.email,
            organization: organizations.name,
            role: memberships.role,
        })
        .from(memberships)
        .innerJoin(users, sql`${users.id} = ${memberships.userId}`)
        .innerJoin(
            organizations,
            sql`${organizations.id} = ${memberships.orgId}`,
        );

    console.table(organizationRows);
    console.table(membershipRows);
}

seed()
    .catch((error) => {
        console.error("Seed 失败：", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await client.end({ timeout: 5 });
    });