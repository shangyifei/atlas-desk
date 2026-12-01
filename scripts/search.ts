import "dotenv/config";

import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import {
  chunks,
  documents,
  documentVersions,
} from "../db/schema";
import { embedText } from "../lib/ai/embedding";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("缺少 DATABASE_URL");
}

const client = postgres(databaseUrl, { max: 1 });
const db = drizzle(client);

// 用 main() 包裹，避免顶层 await（项目是 CJS）。
async function main() {
  const query = process.argv.slice(2).join(" ").trim();

  if (!query) {
    console.error('用法：pnpm search "你的问题"');
    process.exitCode = 1;
    return;
  }

  const vector = await embedText(query);
  const literal = `[${vector.join(",")}]`;
  const distanceExpr = sql<number>`${chunks.embedding} <=> ${literal}::halfvec(2048)`;

  const rows = await db
    .select({
      title: documents.title,
      section: chunks.section,
      content: chunks.content,
      distance: distanceExpr,
    })
    .from(chunks)
    .innerJoin(
      documentVersions,
      eq(chunks.documentVersionId, documentVersions.id),
    )
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(
      and(
        eq(documentVersions.status, "ready"),
        isNull(documents.deletedAt),
        sql`${chunks.embedding} IS NOT NULL`,
      ),
    )
    .orderBy(distanceExpr)
    .limit(5);

  console.log(`\n查询：${query}\n`);

  for (const [index, row] of rows.entries()) {
    const similarity = 1 - Number(row.distance);

    console.log(
      `#${index + 1}  相似度 ${similarity.toFixed(4)}  《${row.title}》${
        row.section ? ` · ${row.section}` : ""
      }`,
    );
    console.log(
      `     ${row.content.replace(/\s+/g, " ").slice(0, 140)}`,
    );
    console.log("");
  }
}

main()
  .catch((error) => {
    console.error("检索失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 5 });
  });