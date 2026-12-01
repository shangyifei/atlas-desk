import { Suspense } from "react";

import { ChatPanel } from "@/components/chat/chat-panel";

export default function ChatPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatShell params={params} />
    </Suspense>
  );
}

async function ChatShell({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;

  return <ChatPanel orgSlug={orgSlug} />;
}

function ChatSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <div className="h-8 w-40 animate-pulse rounded bg-muted" />
      <div className="h-64 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}