import { asc } from "drizzle-orm";
import {
  BookOpenIcon,
  FileTextIcon,
  MessageSquareTextIcon,
} from "lucide-react";
import { Suspense } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { knowledgeSpaces } from "@/db/schema";
import { withTenantTransaction } from "@/db/tenant";
import { requireWorkspace } from "@/lib/auth/workspace";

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

  const { session, membership } =
    await requireWorkspace(orgSlug);

  const spaces = await withTenantTransaction(
    {
      userId: session.user.id,
      orgId: membership.orgId,
    },
    async (transaction) => {
      return transaction
        .select({
          name: knowledgeSpaces.name,
          description: knowledgeSpaces.description,
        })
        .from(knowledgeSpaces)
        .orderBy(asc(knowledgeSpaces.name));
    },
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          工作台
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理 {membership.orgName} 的知识资产和 AI 问答。
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          title="知识空间"
          value={spaces.length}
          icon={<BookOpenIcon className="size-4" />}
        />
        <MetricCard
          title="文档"
          value={0}
          icon={<FileTextIcon className="size-4" />}
        />
        <MetricCard
          title="今日问答"
          value={0}
          icon={
            <MessageSquareTextIcon className="size-4" />
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>知识空间</CardTitle>
          <CardDescription>
            当前组织可访问的知识空间由 RLS 隔离。
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="space-y-2">
            {spaces.map((space) => (
              <div
                key={space.name}
                className="flex items-center justify-between rounded-lg border px-4 py-3"
              >
                <div>
                  <p className="font-medium">
                    {space.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {space.description ??
                      "暂无描述"}
                  </p>
                </div>

                <Badge variant="outline">
                  Ready
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          {icon}
          {title}
        </CardDescription>
        <CardTitle className="text-2xl">
          {value}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}