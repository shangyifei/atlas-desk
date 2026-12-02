import IORedis from "ioredis";

import { getRedisConnectionOptions } from "./queue/connection";

const globalForRateLimit = globalThis as unknown as {
  rateLimitRedis?: IORedis;
};

const redis =
  globalForRateLimit.rateLimitRedis ??
  new IORedis({
    ...getRedisConnectionOptions(),
    // 限流不需要重试：Redis 不可用时快速失败，走 fail-open
    maxRetriesPerRequest: 1,
    connectTimeout: 2000
  });

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.rateLimitRedis = redis;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

/**
 * 固定窗口限流。
 *
 * key 里带上「窗口序号」，每个窗口独立计数。
 * 已知缺陷：跨窗口边界时可能放行双倍限额（见 TD-016）。
 *
 * Redis 故障时放行（fail-open）——限流器不能成为全站单点故障。
 */
export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));

  const key = `rate:${identifier}:${bucket}`;

  try {
    const count = await redis.incr(key);

    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }

    const ttl = await redis.ttl(key);

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetSeconds: ttl > 0 ? ttl : windowSeconds,
    };
  } catch (error) {
    console.warn("[rate-limit] Redis 不可用，本次放行", error);

    return {
      allowed: true,
      remaining: limit,
      resetSeconds: windowSeconds,
    };
  }
}
