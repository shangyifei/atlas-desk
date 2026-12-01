import "dotenv/config";

import { count, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { chunks } from "../db/schema";
import { embedTexts } from "../lib/ai/embedding";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("缺少 DATABASE_URL，请检查 .env");
}

// 回填脚本用 DATABASE_URL（atlas 超级用户），跨组织处理所有 chunk。
// 业务查询仍然走 APP_DATABASE_URL + RLS。
const client = postgres(databaseUrl, { max: 1 });
const db = drizzle(client, { schema: { chunks } });

const BATCH_SIZE = 16;

async function main() {
  const pending = await db
    .select({
      id: chunks.id,
      content: chunks.content,
    })
    .from(chunks)
    .where(isNull(chunks.embedding));

  console.log(`待回填 chunk：${pending.length}`);

  if (pending.length === 0) {
    console.log("没有需要回填的数据");
    return;
  }

  let done = 0;

  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = pending.slice(start, start + BATCH_SIZE);
    const vectors = await embedTexts(
      batch.map((chunk) => chunk.content),
    );

    for (const [index, chunk] of batch.entries()) {
      const vector = vectors[index];

      if (!vector) {
        throw new Error(`第 ${start + index} 条没有返回向量`);
      }

      await db
        .update(chunks)
        .set({ embedding: vector })
        .where(eq(chunks.id, chunk.id));
    }

    done += batch.length;
    console.log(`已回填 ${done}/${pending.length}`);
  }

  const [stats] = await db
    .select({
      total: count(),
      filled: count(chunks.embedding),
    })
    .from(chunks);

  console.log(
    `完成：${stats?.filled ?? 0}/${stats?.total ?? 0} 个 chunk 有向量`,
  );
}

main()
  .catch((error) => {
    console.error("回填失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 5 });
  });