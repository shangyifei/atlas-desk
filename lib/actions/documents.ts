"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { listUserMemberships } from "@/db/access/memberships";
import { ingestMarkdown } from "@/lib/ingestion/ingest";
import { createPendingIngestion } from "@/lib/ingestion/pipeline";
import { ingestionQueue } from "@/lib/queue/ingestion";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { documents } from "@/db/schema";
import { withTenantTransaction } from "@/db/tenant";
import { can } from "@/lib/auth/rbac";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".md", ".markdown", ".mdx", ".txt"];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UploadState {
  status: "idle" | "success" | "error";
  message?: string;
}

export async function uploadDocument(
  _previousState: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const session = await auth();

  if (!session?.user?.id) {
    return { status: "error", message: "登录已失效，请重新登录" };
  }

  const orgSlug = String(formData.get("orgSlug") ?? "");
  const spaceId = String(formData.get("spaceId") ?? "");
  const file = formData.get("file");

  // 顺序很关键：所有校验都在写库之前完成。
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "请选择要上传的文件" };
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      status: "error",
      message: "文件超过 10MB 限制，请拆分后再上传",
    };
  }

  const filename = file.name;
  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return {
      status: "error",
      message: "目前只支持 .md / .markdown / .mdx / .txt",
    };
  }

  if (!UUID_PATTERN.test(spaceId)) {
    return { status: "error", message: "知识空间参数不合法" };
  }

  const memberships = await listUserMemberships(session.user.id);
  const membership = memberships.find((item) => item.orgSlug === orgSlug);

  if (!membership) {
    return { status: "error", message: "当前账号不属于该组织" };
  }

  if (!can(membership.role, "document:write")) {
    return {
      status: "error",
      message: "你没有上传文档的权限，请联系组织管理员",
    };
  }

  const text = await file.text();

  // const result = await ingestMarkdown({
  //   orgId: membership.orgId,
  //   spaceId,
  //   userId: session.user.id,
  //   markdown: text,
  //   title: filename.replace(/\.[^.]+$/, ""),
  //   originalFilename: filename,
  //   mimeType: file.type || "text/markdown",
  //   sizeBytes: file.size,
  // });
  const result = await createPendingIngestion({
    orgId: membership.orgId,
    spaceId,
    userId: session.user.id,
    markdown: text,
    title: filename.replace(/\.[^.]+$/, ""),
    originalFilename: filename,
    mimeType: file.type || "text/markdown",
    sizeBytes: file.size,
  });
  if (result.status === "queued") {
    try {
      await ingestionQueue.add("process", {
        orgId: membership.orgId,
        userId: session.user.id,
        documentId: result.documentId,
        documentVersionId: result.versionId,
      });
    } catch (error) {
      console.error("[upload] 任务入队失败", error);
      return {
        status: "error",
        message: "任务提交失败，请稍后重试",
      };
    }
  }
  if (result.status === "duplicate") {
    return {
      status: "error",
      message: "该文件内容已存在，没有重复导入",
    };
  }

  if (result.status === "empty") {
    return { status: "error", message: "文件没有可提取的文本" };
  }

  if (result.status === "space-not-found") {
    return { status: "error", message: "知识空间不存在或不属于该组织" };
  }

  revalidatePath(`/w/${orgSlug}/knowledge`);

  return {
    status: "success",
    message: `《${filename}》已加入处理队列，请稍后刷新查看`,
  };
}

export async function deleteDocument(formData: FormData): Promise<void> {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const orgSlug = String(formData.get("orgSlug") ?? "");
  const documentId = String(formData.get("documentId") ?? "");

  if (!UUID_PATTERN.test(documentId)) {
    throw new Error("文档参数不合法");
  }

  const memberships = await listUserMemberships(session.user.id);
  const membership = memberships.find((item) => item.orgSlug === orgSlug);

  if (!membership) {
    throw new Error("当前账号不属于该组织");
  }
  if (!can(membership.role, "document:delete")) {
    redirect(`/w/${orgSlug}/knowledge?denied=1`);
  }
  await withTenantTransaction(
    {
      userId: session.user.id,
      orgId: membership.orgId,
    },
    async (transaction) => {
      await transaction
        .update(documents)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(documents.id, documentId),
            eq(documents.orgId, membership.orgId),
          ),
        );
    },
  );

  revalidatePath(`/w/${orgSlug}/knowledge`);
  redirect(`/w/${orgSlug}/knowledge`);
}
