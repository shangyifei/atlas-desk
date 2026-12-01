import "dotenv/config";

import { searchChunksByKeyword, searchChunksByVector, searchChunksHybrid } from "../db/access/knowledge";
import { dbClient } from "../db/client";
import { withTenantTransaction } from "../db/tenant";
import { embedText } from "../lib/ai/embedding";

// 演示用：seed 里的「商一飞 @ 爱伽健康」
const DEMO_CONTEXT = {
  userId: "10000000-0000-4000-8000-000000000001",
  orgId: "00000000-0000-4000-8000-000000000001",
};

async function main() {
  const query = process.argv.slice(2).join(" ").trim();

  if (!query) {
    console.error('用法：pnpm kb:compare "你的问题"');
    process.exitCode = 1;
    return;
  }

  const queryVector = await embedText(query);

  const { vectorHits, keywordHits, hybridHits } =
    await withTenantTransaction(DEMO_CONTEXT, async (transaction) => {
      const vector = await searchChunksByVector(
        transaction,
        DEMO_CONTEXT.orgId,
        queryVector,
        { limit: 5 },
      );

      const keyword = await searchChunksByKeyword(
        transaction,
        DEMO_CONTEXT.orgId,
        query,
        { limit: 5 },
      );

      const hybrid = await searchChunksHybrid(
        transaction,
        DEMO_CONTEXT.orgId,
        query,
        queryVector,
        { limit: 5 },
      );

      return {
        vectorHits: vector,
        keywordHits: keyword,
        hybridHits: hybrid,
      };
    });

  const preview = (text: string) =>
    text.replace(/\s+/g, " ").slice(0, 60);

  console.log(`\n查询：${query}\n`);

  console.log("【纯向量】");
  vectorHits.forEach((hit, index) => {
    console.log(
      `  #${index + 1}  ${(1 - Number(hit.distance)).toFixed(4)}  《${hit.documentTitle}》 ${preview(hit.content)}`,
    );
  });

  console.log("\n【纯关键词】");
  keywordHits.forEach((hit, index) => {
    console.log(
      `  #${index + 1}  ${Number(hit.rank).toFixed(4)}  《${hit.documentTitle}》 ${preview(hit.content)}`,
    );
  });

  console.log("\n【混合 RRF】");
  hybridHits.forEach((hit, index) => {
    console.log(
      `  #${index + 1}  ${hit.score.toFixed(5)}  《${hit.documentTitle}》 ${preview(hit.content)}`,
    );
    console.log(
      `       向量排名 ${hit.vectorRank ?? "-"} / 关键词排名 ${hit.keywordRank ?? "-"}`,
    );
  });

  console.log("");
}

main()
  .catch((error) => {
    console.error("对照检索失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await dbClient.end({ timeout: 5 });
  });