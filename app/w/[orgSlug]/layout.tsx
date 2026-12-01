import { Suspense, type ReactNode } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { requireWorkspace } from "@/lib/auth/workspace";
import { withTenantTransaction } from "@/db/tenant";
import { listConversations } from "@/db/access/chat";

const roleLabels = {
  org_admin: "组织管理员",
  knowledge_admin: "知识管理员",
  support_agent: "客服专员",
} as const;

export default function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <WorkspaceShell params={params}>{children}</WorkspaceShell>
    </Suspense>
  );
}

async function WorkspaceShell({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { session, membership, memberships } = await requireWorkspace(orgSlug);

  const conversationRows = await withTenantTransaction(
    { userId: session.user.id, orgId: membership.orgId },
    (transaction) =>
      listConversations(transaction, {
        orgId: membership.orgId,
        userId: session.user.id,
        limit: 15,
      }),
  );

  const conversations = conversationRows.map((row) => ({
    id: row.id,
    title: row.title ?? "未命名对话",
    timeLabel: new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(row.updatedAt),
  }));

  return (
    <SidebarProvider>
      <AppSidebar
        orgSlug={membership.orgSlug}
        orgName={membership.orgName}
        userName={session.user.name ?? "用户"}
        userEmail={session.user.email ?? ""}
        memberships={memberships}
        conversations={conversations}
      />

      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger />

          <Separator
            orientation="vertical"
            className="data-[orientation=vertical]:h-4"
          />

          <span className="text-sm font-medium">{membership.orgName}</span>

          <Badge variant="outline">{roleLabels[membership.role]}</Badge>
        </header>

        <div className="flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
      正在加载工作空间...
    </div>
  );
}
