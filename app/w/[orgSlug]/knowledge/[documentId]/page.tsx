import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDocumentDetail } from "@/db/access/knowledge";
import { withTenantTransaction } from "@/db/tenant";
import { requireWorkspace } from "@/lib/auth/workspace";
import { deleteDocument } from "@/lib/actions/documents";

const statusLabels = {
  pending: "排队中",
  processing: "处理中",
  ready: "已就绪",
  failed: "失败",
} as const;

export default function DocumentDetailPage({
  params,
}: {
  params: Promise<{ orgSlug: string; documentId: string }>;
}) {
  return (
    <Suspense fallback={<p>正在加载文档...</p>}>
      <DocumentDetailContent params={params} />
    </Suspense>
  );
}

async function DocumentDetailContent({
  params,
}: {
  params: Promise<{ orgSlug: string; documentId: string }>;
}) {
  const { orgSlug, documentId } = await params;
  const { session, membership } = await requireWorkspace(orgSlug);

  const detail = await withTenantTransaction(
    {
      userId: session.user.id,
      orgId: membership.orgId,
    },
    (transaction) =>
      getDocumentDetail(
        transaction,
        membership.orgId,
        documentId,
      ),
  );

  if (!detail) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <Link
          href={`/w/${orgSlug}/knowledge`}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← 返回知识库
        </Link>

        <h1 className="mt-2 font-heading text-2xl font-semibold">
          {detail.title}
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          {detail.spaceName}
          {detail.version
            ? ` · ${detail.version.originalFilename} · ${(
                detail.version.sizeBytes / 1024
              ).toFixed(1)} KB`
            : null}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>版本信息</CardTitle>
        </CardHeader>

        <CardContent className="space-y-2 text-sm">
          {detail.version ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">状态</span>
                <Badge
                  variant={
                    detail.version.status === "failed"
                      ? "destructive"
                      : "secondary"
                  }
                >
                  {statusLabels[detail.version.status]}
                </Badge>
              </div>

              <p>
                <span className="text-muted-foreground">版本</span>{" "}
                v{detail.version.version}
              </p>

              <p className="break-all">
                <span className="text-muted-foreground">
                  checksum
                </span>{" "}
                <span className="font-mono text-xs">
                  {detail.version.checksum}
                </span>
              </p>

              {detail.version.errorMessage ? (
                <p className="text-destructive">
                  {detail.version.errorMessage}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">还没有版本</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            切块预览（{detail.chunks.length}）
          </CardTitle>
          <CardDescription>
            每块显示章节归属和字符区间，后续引用定位用的是同一组偏移。
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="space-y-3">
            {detail.chunks.map((chunk) => (
              <div
                key={chunk.id}
                className="rounded-lg border p-3"
              >
                <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline">
                    #{chunk.chunkIndex}
                  </Badge>
                  <span>{chunk.section ?? "无章节"}</span>
                  <span>·</span>
                  <span>约 {chunk.tokenCount} tokens</span>
                </div>

                <p className="whitespace-pre-wrap text-sm">
                  {chunk.content}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <form action={deleteDocument}>
        <input type="hidden" name="orgSlug" value={orgSlug} />
        <input
          type="hidden"
          name="documentId"
          value={detail.id}
        />

        <Button type="submit" variant="destructive">
          删除文档
        </Button>
      </form>
    </div>
  );
}