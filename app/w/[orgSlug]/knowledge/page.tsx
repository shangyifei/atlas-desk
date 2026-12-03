import { Suspense } from "react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { IngestionWatcher } from "@/components/ingestion-watcher";
import { can } from "@/lib/auth/rbac";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UploadForm } from "@/components/upload-form";
import {
  listDocuments,
  listKnowledgeSpaces,
  type DocumentListRow,
} from "@/db/access/knowledge";
import { withTenantTransaction } from "@/db/tenant";
import { requireWorkspace } from "@/lib/auth/workspace";

const statusLabels = {
  pending: "排队中",
  processing: "处理中",
  ready: "已就绪",
  failed: "失败",
} as const;

export default function KnowledgePage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ denied?: string }>;
}) {
  return (
    <Suspense fallback={<p>正在加载知识库...</p>}>
      <KnowledgeContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function KnowledgeContent({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ denied?: string }>;
}) {
  const { orgSlug } = await params;
  const { denied } = await searchParams;
  const { session, membership } = await requireWorkspace(orgSlug);

  const { spaces, documents } = await withTenantTransaction(
    {
      userId: session.user.id,
      orgId: membership.orgId,
    },
    async (transaction) => ({
      spaces: await listKnowledgeSpaces(transaction, membership.orgId),
      documents: await listDocuments(transaction, membership.orgId),
    }),
  );

  const hasPending = documents.some(
    (document) =>
      document.latestVersion?.status === "pending" ||
      document.latestVersion?.status === "processing",
  );

  const spaceNames = new Map(spaces.map((space) => [space.id, space.name]));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {denied === "1" ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          你没有删除文档的权限。
        </div>
      ) : null}
      <IngestionWatcher active={hasPending} />
      <div>
        <h1 className="font-heading text-2xl font-semibold">知识库</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {membership.orgName} 的文档会先解析、切块，再进入可检索状态。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>导入文档</CardTitle>
          <CardDescription>
            上传后立即完成解析与切块，当前版本不包含向量化。
          </CardDescription>
        </CardHeader>

        <CardContent>
          {spaces.length === 0 ? (
           
            <p className="text-sm text-muted-foreground">
              该组织还没有知识空间，请先创建。
          
            </p>
          ) : can(membership.role, "document:write") ? (
            <UploadForm orgSlug={orgSlug} spaces={spaces} />
            
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>只读访问</CardTitle>
                <CardDescription>
                  你的角色是「客服专员」，可以查看和提问，但无法上传文档。
                  如需导入资料，请联系知识管理员。
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>文档列表</CardTitle>
          <CardDescription>共 {documents.length} 份文档</CardDescription>
        </CardHeader>

        <CardContent>
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              还没有文档。上传一份 Markdown 试试。
            </p>
          ) : (
            <div className="divide-y">
              {documents.map((document) => (
                <DocumentRow
                  key={document.id}
                  document={document}
                  orgSlug={orgSlug}
                  spaceName={spaceNames.get(document.spaceId) ?? "未知空间"}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DocumentRow({
  document,
  spaceName,
  orgSlug,
}: {
  document: DocumentListRow;
  spaceName: string;
  orgSlug: string;
}) {
  const version = document.latestVersion;

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <Link
          href={`/w/${orgSlug}/knowledge/${document.id}`}
          className="truncate font-medium hover:underline"
        >
          {document.title}
        </Link>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {spaceName}
          {" · "}
          {version
            ? `v${version.version} · ${version.chunkCount} 个片段`
            : "暂无版本"}
          {" · "}
          {new Intl.DateTimeFormat("zh-CN", {
            dateStyle: "medium",
          }).format(document.createdAt)}
        </p>
      </div>

      {version ? (
        <Badge
          variant={
            version.status === "failed"
              ? "destructive"
              : version.status === "ready"
                ? "secondary"
                : "outline"
          }
        >
          {statusLabels[version.status]}
        </Badge>
      ) : null}
    </div>
  );
}
