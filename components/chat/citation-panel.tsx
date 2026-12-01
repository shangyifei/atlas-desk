"use client";

import { XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { ChatSource } from "@/lib/chat/prompt";

export function CitationPanel({
  citation,
  onClose,
}: {
  citation: ChatSource | null;
  onClose: () => void;
}) {
  if (!citation) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        点击回答中的 [1] 查看引用原文
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-sm font-medium">引用 [{citation.index}]</span>

        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <XIcon className="size-4" />
          <span className="sr-only">关闭</span>
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <p className="text-sm font-medium">{citation.documentTitle}</p>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {citation.section ? (
            <Badge variant="outline">{citation.section}</Badge>
          ) : null}

          <span>第 {citation.chunkIndex + 1} 块</span>
          <span>相关度 {citation.score.toFixed(3)}</span>
        </div>

        <Separator className="my-3" />

        <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
          {citation.content}
        </p>
      </div>
    </div>
  );
}
