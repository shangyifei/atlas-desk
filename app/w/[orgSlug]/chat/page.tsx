import { Suspense } from "react";

import { withTenantTransaction } from "@/db/tenant";
import { loadConversationTurns } from "@/db/access/chat";
import { requireWorkspace } from "@/lib/auth/workspace";

import { ChatPanel } from "@/components/chat/chat-panel";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default function ChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatShell params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ChatShell({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { orgSlug } = await params;
  const { c } = await searchParams;
  if (!c || !UUID_PATTERN.test(c)) {
    return (
      <ChatPanel
        key="new"
        orgSlug={orgSlug}
        initialConversationId={null}
        initialTurns={[]}
      />
    );
  } else {
    const { session, membership } = await requireWorkspace(orgSlug);

    const data = await withTenantTransaction(
      { userId: session.user.id, orgId: membership.orgId },
      (transaction) =>
        loadConversationTurns(transaction, {
          orgId: membership.orgId,
          userId: session.user.id,
          conversationId: c,
                 }),
    );
    console.log(data);
    // 会话不存在或不属于当前用户 → 当作新对话
    if (!data) {
      return (
        <ChatPanel
          key="new"
          orgSlug={orgSlug}
          initialConversationId={null}
          initialTurns={[]}
        />
      );
    }

    const turns = data.turns.map((turn) => ({
      id: turn.id,
      role: turn.role,
      content: turn.content,
      streaming: false,
      citations: turn.citations.map((citation, index) => ({
        chunkId: citation.chunkId,
        documentId: citation.documentId,
        documentTitle: citation.documentTitle,
        chunkIndex: citation.chunkIndex,
        section: citation.section,
        score: citation.score,
        content: citation.content ?? "",
        index: index + 1,
      })),
    }));

    return (
      <ChatPanel
        key={data.conversation.id}
        orgSlug={orgSlug}
        initialConversationId={data.conversation.id}
        initialTurns={turns}
      />
    );
  }
}

function ChatSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <div className="h-8 w-40 animate-pulse rounded bg-muted" />
      <div className="h-64 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
