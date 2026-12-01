import "dotenv/config";

import postgres from "postgres";
import {
  afterAll,
  describe,
  expect,
  it,
} from "vitest";

const databaseUrl = process.env.APP_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("缺少 APP_DATABASE_URL");
}

const sql = postgres(databaseUrl, {
  max: 1,
});

const ids = {
  aijiaOrg: "00000000-0000-4000-8000-000000000001",
  shiguoOrg: "00000000-0000-4000-8000-000000000002",
} as const;

// seed 中两个组织的标志性内容，用于验证「对方的数据一条都不该出现」。
const SHIGUO_DOC_ID = "40000000-0000-4000-8000-000000000002";
const SHIGUO_DOC_TITLE = "拾果健康私有部署 FAQ";
const SHIGUO_CHUNK_MARKER = "拾果健康企业版支持私有化部署";
const AIJIA_DOC_TITLE = "爱伽健康客服知识库说明";

afterAll(async () => {
  await sql.end({
    timeout: 5,
  });
});

describe("文档管线 RLS", () => {
  it("爱伽健康 读到的每一行都属于爱伽健康", async () => {
    const result = await sql.begin(async (tx) => {
      await tx`
        SELECT set_config(
          'app.current_org_id',
          ${ids.aijiaOrg},
          true
        )
      `;

      const documents = await tx`
        SELECT id, org_id, title
        FROM documents
        ORDER BY title
      `;

      const chunks = await tx`
        SELECT
          chunks.org_id AS chunk_org_id,
          documents.org_id AS document_org_id,
          chunks.content
        FROM chunks
        JOIN documents ON documents.id = chunks.document_id
      `;

      return {
        documents,
        chunks,
      };
    });

    expect(result.documents.length).toBeGreaterThan(0);

    for (const document of result.documents) {
      expect(document.org_id).toBe(ids.aijiaOrg);
    }

    for (const chunk of result.chunks) {
      expect(chunk.chunk_org_id).toBe(ids.aijiaOrg);
      expect(chunk.document_org_id).toBe(ids.aijiaOrg);
    }

    // 隔离：拾果的文档和内容一条都不该出现。
    expect(
      result.documents.map((document) => document.title),
    ).not.toContain(SHIGUO_DOC_TITLE);

    expect(
      result.chunks.filter((chunk) =>
        chunk.content.includes(SHIGUO_CHUNK_MARKER),
      ),
    ).toHaveLength(0);
  });

  it("拾果健康 读到的每一行都属于拾果健康", async () => {
    const result = await sql.begin(async (tx) => {
      await tx`
        SELECT set_config(
          'app.current_org_id',
          ${ids.shiguoOrg},
          true
        )
      `;

      const documents = await tx`
        SELECT id, org_id, title
        FROM documents
        ORDER BY title
      `;

      const chunks = await tx`
        SELECT chunks.org_id AS chunk_org_id
        FROM chunks
        JOIN documents ON documents.id = chunks.document_id
      `;

      return {
        documents,
        chunks,
      };
    });

    expect(result.documents.length).toBeGreaterThan(0);

    for (const document of result.documents) {
      expect(document.org_id).toBe(ids.shiguoOrg);
    }

    for (const chunk of result.chunks) {
      expect(chunk.chunk_org_id).toBe(ids.shiguoOrg);
    }

    expect(
      result.documents.map((document) => document.title),
    ).not.toContain(AIJIA_DOC_TITLE);
  });

  it("即使知道对方的 document_id，也查不到", async () => {
    const rows = await sql.begin(async (tx) => {
      await tx`
        SELECT set_config(
          'app.current_org_id',
          ${ids.aijiaOrg},
          true
        )
      `;

      return tx`
        SELECT id, title
        FROM documents
        WHERE id = ${SHIGUO_DOC_ID}
      `;
    });

    expect(rows).toHaveLength(0);
  });

  it("没有组织上下文时读不到文档", async () => {
    const result = await sql.begin(async (tx) => {
      return {
        documents: await tx`
          SELECT COUNT(*)::int AS count FROM documents
        `,
        chunks: await tx`
          SELECT COUNT(*)::int AS count FROM chunks
        `,
      };
    });

    expect(result.documents[0]?.count).toBe(0);
    expect(result.chunks[0]?.count).toBe(0);
  });

  it("禁止向其他组织写文档", async () => {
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
          INSERT INTO documents (
            org_id,
            space_id,
            title,
            source_type
          )
          VALUES (
            ${ids.shiguoOrg},
            '30000000-0000-4000-8000-000000000003',
            '越权文档',
            'markdown'
          )
        `;

        throw new Error("RLS 未拦截跨组织写入");
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toMatchObject({
      code: "42501",
    });
  });
});