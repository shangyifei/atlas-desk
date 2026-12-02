import { and, eq, gte, sql } from "drizzle-orm";

import { messages } from "@/db/schema";
import type { TenantTransaction } from "@/db/tenant";
import { REFUSAL_MARKER } from "./chat/prompt";

export interface MonthlyUsage {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  refusals: number;
}

export async function getMonthlyUsage(
  transaction: TenantTransaction,
  orgId: string,
): Promise<MonthlyUsage> {
  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );

  const [row] = await transaction
    .select({
      requests: sql<number>`count(*)::int`,
      inputTokens: sql<number>`coalesce(sum(${messages.promptTokens}), 0)::int`,
      outputTokens: sql<number>`coalesce(sum(${messages.completionTokens}), 0)::int`,
      avgLatency: sql<
        number | null
      >`avg(${messages.latencyMs})`,
      p95Latency: sql<
        number | null
      >`percentile_cont(0.95) within group (order by ${messages.latencyMs})`,
      refusals: sql<number>`count(*) filter (where ${messages.content} like ${`%${REFUSAL_MARKER}%`})::int`,
    })
    .from(messages)
    .where(
      and(
        eq(messages.orgId, orgId),
        eq(messages.role, "assistant"),
        gte(messages.createdAt, monthStart),
      ),
    );

  const inputTokens = Number(row?.inputTokens ?? 0);
  const outputTokens = Number(row?.outputTokens ?? 0);

  return {
    requests: Number(row?.requests ?? 0),
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    avgLatencyMs: row?.avgLatency ? Number(row.avgLatency) : null,
    p95LatencyMs: row?.p95Latency ? Number(row.p95Latency) : null,
    refusals: Number(row?.refusals ?? 0),
  };
}