"use client";

import { SendIcon, SparklesIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ChatSource } from "@/lib/chat/prompt";

import { ChatMessage } from "./chat-message";
import { CitationPanel } from "./citation-panel";

export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: ChatSource[];
  streaming: boolean;
}

const EXAMPLES = [
  "企业版每月可以问多少次？",
  "支持私有部署吗？",
  "客户资料能不能导出？",
];

export function ChatPanel({
  orgSlug,
  initialConversationId = null,
  initialTurns = [],
}: {
  orgSlug: string;
  initialConversationId?: string | null;
  initialTurns?: ChatTurn[];
}) {
  const [turns, setTurns] = useState<ChatTurn[]>(initialTurns);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<ChatSource | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(
    initialConversationId,
  );
  const isMobile = useIsMobile();

  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [turns]);

  function decodeCitations(headerValue: string): ChatSource[] {
    const binary = atob(headerValue);

    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async function send(question: string) {
    const trimmed = question.trim();

    if (!trimmed || isStreaming) {
      return;
    }

    setInput("");
    setError(null);
    setIsStreaming(true);

    const assistantId = crypto.randomUUID();

    setTurns((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        citations: [],
        streaming: false,
      },
      {
        id: assistantId,
        role: "assistant",
        content: "",
        citations: [],
        streaming: true,
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgSlug,
          message: trimmed,
          ...(conversationId ? { conversationId } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? `请求失败（${response.status}）`);
        setTurns((prev) =>
          prev.filter((turn) => turn.id !== assistantId),
        );
        return;
      }

      const rawCitations = response.headers.get("X-Atlas-Citations");
      const nextConversationId = response.headers.get("X-Atlas-Conversation");
      if (nextConversationId) {
        setConversationId(nextConversationId);
        window.history.replaceState(null, "", `/w/${orgSlug}/chat?c=${nextConversationId}`);
      }

      const citations: ChatSource[] = rawCitations
        ? decodeCitations(rawCitations)
        : [];

      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === assistantId ? { ...turn, citations } : turn,
        ),
      );

      const reader = response.body?.getReader();

      if (!reader) {
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        const snapshot = buffer;

        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === assistantId ? { ...turn, content: snapshot } : turn,
          ),
        );
      }
    } catch (streamError) {
      if ((streamError as Error).name === "AbortError") {
        // 用户主动停止，不算错误
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === assistantId && turn.content.length === 0
              ? { ...turn, content: "已停止生成。" }
              : turn,
          ),
        );
        return;
      }
      console.error(streamError);
      setError("连接中断，请重试");
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === assistantId && turn.content.length === 0 ? { ...turn, content: "回答失败，请稍后重试。"} : turn
        ),
      );
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === assistantId ? { ...turn, streaming: false } : turn,
        ),
      );
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  return (
    <div className="-m-4 flex h-[calc(100svh-3.5rem)] min-h-0 md:-m-6">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* 消息区 */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto w-full max-w-3xl space-y-6">
            {turns.length === 0 ? (
              <EmptyState onPick={send} />
            ) : (
              turns.map((turn) => (
                <ChatMessage
                  key={turn.id}
                  turn={turn}
                  onCitationClick={setActiveCitation}
                />
              ))
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* 错误 */}
        {error ? (
          <div className="mx-auto w-full max-w-3xl px-4 pb-2">
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          </div>
        ) : null}

        {/* 输入区 */}
        <div className="border-t bg-background/80 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl p-3">
            <div className="flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={1}
                placeholder="问问当前知识库里的内容…"
                className="max-h-40 min-h-11 resize-none"
              />{" "}
              {isStreaming ? (
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-11 shrink-0"
                  onClick={stop}
                >
                  <SquareIcon className="size-4" />
                  <span className="sr-only">停止生成</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={input.trim().length === 0}
                  onClick={() => void send(input)}
                >
                  <SendIcon className="size-4" />
                  <span className="sr-only">发送</span>
                </Button>
              )}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              Enter 发送，Shift + Enter 换行。回答只依据当前组织的知识库。
            </p>
          </div>
        </div>
      </div>

      {/* 引用面板 */}
      {isMobile ? (
        <Sheet
          open={activeCitation !== null}
          onOpenChange={(open) => {
            if (!open) {
              setActiveCitation(null);
            }
          }}
        >
          <SheetContent
            side="bottom"
            className="h-[75vh] p-0"
            showCloseButton={false}
          >
            <SheetTitle className="sr-only">引用原文</SheetTitle>
            <SheetDescription className="sr-only">
              回答中引用的文档片段
            </SheetDescription>

            <CitationPanel
              citation={activeCitation}
              onClose={() => setActiveCitation(null)}
            />
          </SheetContent>
        </Sheet>
      ) : (
        <aside className="hidden w-80 shrink-0 border-l lg:block">
          <CitationPanel
            citation={activeCitation}
            onClose={() => setActiveCitation(null)}
          />
        </aside>
      )}
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (question: string) => void }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <SparklesIcon className="size-6 text-muted-foreground" />
      </div>

      <h2 className="mt-4 font-heading text-lg font-semibold">
        从知识库里找答案
      </h2>

      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        基于当前组织上传的文档回答，每个结论都会标注来源。
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <Button
            key={example}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPick(example)}
          >
            {example}
          </Button>
        ))}
      </div>
    </div>
  );
}
