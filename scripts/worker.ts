import "dotenv/config";

import { Worker } from "bullmq";

import { getRedisConnectionOptions } from "../lib/queue/connection";
import { INGESTION_QUEUE, type IngestionJobData } from "../lib/queue/ingestion";
import { processIngestionJob } from "@/lib/ingestion/pipeline";

const worker = new Worker<IngestionJobData>(
  INGESTION_QUEUE,
  async (job) => {
    console.log(`[worker] 开始处理 ${job.id}`, job.data);
    const result = await processIngestionJob({
      ...job.data,
      attempt: job.attemptsMade + 1,
    });
    console.log(
      `[worker] ${job.id} 处理完成 ${job.id}，生成${result.chunkCount}个切块`,
    );
  },
  {
    connection: getRedisConnectionOptions(),
    concurrency: 2,
  },
);

worker.on("completed", (job) => {
  console.log(`[worker] ✔ ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`[worker] ✘ ${job?.id}`, error.message);
});

console.log("[worker] 已启动，等待任务…");

process.on("SIGINT", async () => {
  console.log("\n[worker] 正在停止…");
  await worker.close();
  process.exit(0);
});
