import { and, asc, eq, isNull, sql } from "drizzle-orm";
import {
  BookOpenIcon,
  CoinsIcon,
  FileTextIcon,
  MessageSquareTextIcon,
  ShieldAlertIcon,
  TimerIcon,
} from "lucide-react";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { documents, knowledgeSpaces, organizations } from "@/db/schema";
import { withTenantTransaction } from "@/db/tenant";
import { requireWorkspace } from "@/lib/auth/workspace";
import { getMonthlyUsage } from "@/lib/usage";
import { evaluateQuota } from "@/lib/quota";

export default function DashboardPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  return (
    <Suspense fallback={<p>正在加载工作台...</p>}>
      <DashboardContent params={params} />
    </Suspense>
  );
}

async function DashboardContent({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { session, membership } = await requireWorkspace(orgSlug);

  const { spaces, documentCount, usage, quota } = await withTenantTransaction(
    {
      userId: session.user.id,
      orgId: membership.orgId,
    },
    async (transaction) => {
      const spaceRows = await transaction
        .select({
          id: knowledgeSpaces.id,
          name: knowledgeSpaces.name,
          description: knowledgeSpaces.description,
          documentCount: sql<number>`count(${documents.id})::int`,
        })
        .from(knowledgeSpaces)
        .leftJoin(
          documents,
          and(
            eq(documents.spaceId, knowledgeSpaces.id),
            isNull(documents.deletedAt),
          ),
        )
        .where(eq(knowledgeSpaces.orgId, membership.orgId))
        .groupBy(
          knowledgeSpaces.id,
          knowledgeSpaces.name,
          knowledgeSpaces.description,
        )
        .orderBy(asc(knowledgeSpaces.name));

      const [docTotal] = await transaction
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(documents)
        .where(
          and(
            eq(documents.orgId, membership.orgId),
            isNull(documents.deletedAt),
          ),
        );
      const [org] = await transaction
        .select({ limit: organizations.monthlyTokenQuota })
        .from(organizations)
        .where(eq(organizations.id, membership.orgId))
        .limit(1);
      const usage = await getMonthlyUsage(transaction, membership.orgId);
      const quota = evaluateQuota(usage.totalTokens, org?.limit ?? 1_000_000);
      return {
        spaces: spaceRows,
        documentCount: Number(docTotal?.count ?? 0),
        usage: usage,
        quota: quota,
      };
    },
  );

  const formatMs = (value: number | null) =>
    value ? `${(value / 1000).toFixed(1)}s` : "—";

  const refusalRate =
    usage.requests > 0
      ? `${((usage.refusals / usage.requests) * 100).toFixed(1)}%`
      : "—";

  const scaleStats = [
    {
      title: "知识空间",
      value: spaces.length,
      icon: <BookOpenIcon className="size-4" />,
    },
    {
      title: "文档",
      value: documentCount,
      icon: <FileTextIcon className="size-4" />,
    },
    {
      title: "本月问答",
      value: usage.requests,
      icon: <MessageSquareTextIcon className="size-4" />,
    },
  ];

  const usageStats = [
    {
      title: "Token 消耗",
      value: usage.totalTokens.toLocaleString("zh-CN"),
      hint: `配额 ${quota.usedPercent.toFixed(1)}%（上限 ${quota.limit.toLocaleString("zh-CN")}）`,
      icon: <CoinsIcon className="size-4" />,
    },
    {
      title: "平均延迟",
      value: formatMs(usage.avgLatencyMs),
      hint: `P95 ${formatMs(usage.p95LatencyMs)}`,
      icon: <TimerIcon className="size-4" />,
    },
    {
      title: "拒答率",
      value: refusalRate,
      hint: `共 ${usage.refusals} 次拒答`,
      icon: <ShieldAlertIcon className="size-4" />,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold">工作台</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理 {membership.orgName} 的知识资产和 AI 问答。
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {scaleStats.map((stat) => (
          <MetricCard
            key={stat.title}
            title={stat.title}
            value={stat.value}
            icon={stat.icon}
          />
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {usageStats.map((stat) => (
          <MetricCard
            key={stat.title}
            title={stat.title}
            value={stat.value}
            hint={stat.hint}
            icon={stat.icon}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>知识空间</CardTitle>
          <CardDescription>
            当前组织可访问的知识空间由 RLS 隔离。
          </CardDescription>
        </CardHeader>

        <CardContent>
          {spaces.length === 0 ? (
            <p className="text-sm text-muted-foreground">还没有知识空间。</p>
          ) : (
            <div className="space-y-2">
              {spaces.map((space) => (
                <div
                  key={space.id}
                  className="flex items-center justify-between rounded-lg border px-4 py-3"
                >
                  <div>
                    <p className="font-medium">{space.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {space.description ?? "暂无描述"}
                    </p>
                  </div>

                  <Badge variant="outline">{space.documentCount} 份文档</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  title,
  value,
  hint,
  icon,
}: {
  title: string;
  value: number | string;
  hint?: string;
  icon: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          {icon}
          {title}
        </CardDescription>

        <CardTitle className="text-2xl">{value}</CardTitle>

        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  );
}
