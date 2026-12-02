import type { ConnectionOptions } from "bullmq";

/**
 * 从 REDIS_URL 解析出 BullMQ 需要的连接参数。
 *
 * maxRetriesPerRequest 必须为 null —— BullMQ 的 worker
 * 需要长时间阻塞取任务，默认重试上限会把它断开。
 */
export function getRedisConnectionOptions(): ConnectionOptions {
  const url = process.env.REDIS_URL;

  if (!url) {
    throw new Error("缺少 REDIS_URL，请检查 .env");
  }

  const parsed = new URL(url);

  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    maxRetriesPerRequest: null,
  };
}