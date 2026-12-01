import { pgEnum, pgTable, uuid, text, timestamp, uniqueIndex, index, halfvec, integer, foreignKey, jsonb } from "drizzle-orm/pg-core"

export const membershipRole = pgEnum("membership_role", ["org_admin", "knowledge_admin", "support_agent"]);

export const knowledgeSpaceVisibility = pgEnum("knowledge_space_visibility", ["organization", "restricted"]);

export const documentSourceType = pgEnum("document_source_type", ["markdown", "txt", "pdf", "docx"]);

export const documentVersionStatus = pgEnum("document_version_status", ["pending", "processing", "ready", "failed"]);

export const ingestionJobStatus = pgEnum("ingestion_job_status", ["queued", "running", "succeeded", "failed", "cancelled"]);

export const ingestionJobStage = pgEnum("ingestion_job_stage", ["parse", "chunk", "embed", "index", "complete"]);
export const messageRole = pgEnum("message_role", [
  "user",
  "assistant",
]);

export interface StoredCitation {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  section: string | null;
  score: number;
}

export const organizations = pgTable(
    "organizations",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    },
    (table) => [uniqueIndex("organizations_slug_unique").on(table.slug)]
);

export const users = pgTable(
    "users",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        email: text("email").notNull(),
        name: text("name"),
        passwordHash: text("password_hash"),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    },
    (table) => [uniqueIndex("users_email_unique").on(table.email)]
);

export const memberships = pgTable(
    "memberships",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        orgId: uuid("org_id").notNull().references(() => organizations.id, {
            onDelete: "cascade",
        }),
        userId: uuid("user_id").notNull().references(() => users.id, {
            onDelete: "cascade",
        }),
        role: membershipRole("role").default("support_agent").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("memberships_org_user_unique").on(table.orgId, table.userId),
        // index("memberships_org_id_idx").on(table.orgId), 联合索引可以支持只查询org_id,因为org_id是联合索引的第一列
        index("memberships_user_id_idx").on(table.userId),
    ]
);

export const knowledgeSpaces = pgTable(
    "knowledge_spaces",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        orgId: uuid("org_id").notNull().references(() => organizations.id, {
            onDelete: "cascade",
        }),
        name: text("name").notNull(),
        description: text("description"),
        visibility: knowledgeSpaceVisibility("visibility").default("organization").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    },
    (table) => [
        index("knowledge_spaces_org_id_idx").on(table.orgId),
        uniqueIndex("knowledge_spaces_id_org_unique").on(table.id, table.orgId),
    ]
);

export const documents = pgTable(
    "documents",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        orgId: uuid("org_id").notNull().references(() => organizations.id, {
            onDelete: "cascade",
        }),
        spaceId: uuid("space_id").notNull(),
        title: text("title").notNull(),
        sourceType: documentSourceType("source_type").notNull(),
        createdBy: uuid("created_by").references(() => users.id, {
            onDelete: "set null",
        }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
        deletedAt: timestamp("deleted_at", { withTimezone: true }),
    },
    (table) => [
        index("documents_org_space_idx").on(table.orgId, table.spaceId),
        uniqueIndex("documents_id_org_unique").on(table.id, table.orgId),
        foreignKey({
            name: "documents_space_org_fk",
            columns: [table.spaceId, table.orgId],
            foreignColumns: [
                knowledgeSpaces.id,
                knowledgeSpaces.orgId,
            ],
        }).onDelete("cascade"),
    ],
);

export const documentVersions = pgTable(
    "document_versions",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        orgId: uuid("org_id").notNull().references(() => organizations.id, {
            onDelete: "cascade",
        }),
        documentId: uuid("document_id").notNull(),
        version: integer("version").default(1).notNull(),
        status: documentVersionStatus("status").default("pending").notNull(),
        checksum: text("checksum").notNull(),
        originalFilename: text("original_filename").notNull(),
        mimeType: text("mime_type").notNull(),
        storageKey: text("storage_key").notNull(),
        sizeBytes: integer("size_bytes").notNull(),
        extractedText: text("extracted_text"),
        errorMessage: text("error_message"),
        chunkCount: integer("chunk_count").default(0).notNull(),
        createdBy: uuid("created_by").references(() => users.id, {
            onDelete: "set null",
        }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    },
    (table) => [
        index("document_versions_document_idx").on(
            table.documentId,
        ),

        uniqueIndex(
            "document_versions_document_version_unique",
        ).on(table.documentId, table.version),

        uniqueIndex(
            "document_versions_org_checksum_unique",
        ).on(table.orgId, table.checksum),

        uniqueIndex(
            "document_versions_id_document_org_unique",
        ).on(table.id, table.documentId, table.orgId),

        foreignKey({
            name: "document_versions_document_org_fk",
            columns: [table.documentId, table.orgId],
            foreignColumns: [
                documents.id,
                documents.orgId,
            ],
        }).onDelete("cascade"),
    ],
);

export const ingestionJobs = pgTable(
    "ingestion_jobs",
    {
        id: uuid("id").defaultRandom().primaryKey(),

        orgId: uuid("org_id")
            .notNull()
            .references(() => organizations.id, {
                onDelete: "cascade",
            }),

        documentId: uuid("document_id").notNull(),
        documentVersionId: uuid("document_version_id").notNull(),

        status: ingestionJobStatus("status")
            .default("queued")
            .notNull(),

        stage: ingestionJobStage("stage")
            .default("parse")
            .notNull(),

        attempts: integer("attempts").default(0).notNull(),
        maxAttempts: integer("max_attempts").default(3).notNull(),

        idempotencyKey: text("idempotency_key").notNull(),
        errorMessage: text("error_message"),

        startedAt: timestamp("started_at", {
            withTimezone: true,
        }),

        completedAt: timestamp("completed_at", {
            withTimezone: true,
        }),

        createdAt: timestamp("created_at", {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp("updated_at", {
            withTimezone: true,
        })
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("ingestion_jobs_org_status_idx").on(
            table.orgId,
            table.status,
        ),

        uniqueIndex(
            "ingestion_jobs_org_idempotency_unique",
        ).on(table.orgId, table.idempotencyKey),

        foreignKey({
            name: "ingestion_jobs_version_document_org_fk",
            columns: [
                table.documentVersionId,
                table.documentId,
                table.orgId,
            ],
            foreignColumns: [
                documentVersions.id,
                documentVersions.documentId,
                documentVersions.orgId,
            ],
        }).onDelete("cascade"),
    ],
);

export const chunks = pgTable(
    "chunks",
    {
        id: uuid("id").defaultRandom().primaryKey(),

        orgId: uuid("org_id")
            .notNull()
            .references(() => organizations.id, {
                onDelete: "cascade",
            }),

        documentId: uuid("document_id").notNull(),
        documentVersionId: uuid("document_version_id").notNull(),

        chunkIndex: integer("chunk_index").notNull(),
        content: text("content").notNull(),
        contentHash: text("content_hash").notNull(),
        tokenCount: integer("token_count").notNull(),

        pageNumber: integer("page_number"),
        section: text("section"),

        metadata: jsonb("metadata")
            .$type<Record<string, unknown>>()
            .default({})
            .notNull(),

        embedding: halfvec("embedding", {
            dimensions: 2048,
        }),

        createdAt: timestamp("created_at", {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index("chunks_org_document_idx").on(
            table.orgId,
            table.documentId,
        ),

        uniqueIndex("chunks_version_index_unique").on(
            table.documentVersionId,
            table.chunkIndex,
        ),

        foreignKey({
            name: "chunks_version_document_org_fk",
            columns: [
                table.documentVersionId,
                table.documentId,
                table.orgId,
            ],
            foreignColumns: [
                documentVersions.id,
                documentVersions.documentId,
                documentVersions.orgId,
            ],
        }).onDelete("cascade"),
    ],
);


export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "cascade",
      }),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, {
        onDelete: "cascade",
      }),

    title: text("title"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("conversations_org_user_idx").on(
      table.orgId,
      table.userId,
    ),

    // 复合外键需要它作为引用目标
    uniqueIndex("conversations_id_org_unique").on(
      table.id,
      table.orgId,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "cascade",
      }),

    conversationId: uuid("conversation_id").notNull(),

    role: messageRole("role").notNull(),

    content: text("content").notNull(),

    // 引用是历史快照：文档以后变了，也不该改写过去的回答
    citations: jsonb("citations")
      .$type<StoredCitation[]>()
      .default([])
      .notNull(),

    model: text("model"),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    latencyMs: integer("latency_ms"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("messages_conversation_idx").on(
      table.conversationId,
      table.createdAt,
    ),

    foreignKey({
      name: "messages_conversation_org_fk",
      columns: [table.conversationId, table.orgId],
      foreignColumns: [
        conversations.id,
        conversations.orgId,
      ],
    }).onDelete("cascade"),
  ],
);
