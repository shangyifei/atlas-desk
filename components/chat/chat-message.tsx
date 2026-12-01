"use client";

import { SparklesIcon } from "lucide-react";

import type { ChatSource } from "@/lib/chat/prompt";

import type { ChatTurn } from "./chat-panel";

export function ChatMessage({
  turn,
  onCitationClick,
}: {
  turn: ChatTurn;
  onCitationClick: (citation: ChatSource) => void;
}) {
  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {turn.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
        <SparklesIcon className="size-3.5 text-muted-foreground" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="whitespace-pre-wrap text-sm leading-7">
          {renderContent(
            turn.content,
            turn.citations,
            onCitationClick,
          )}

          {turn.streaming ? (
            <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground align-middle" />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function renderContent(
  content: string,
  citations: ChatSource[],
  onCitationClick: (citation: ChatSource) => void,
) {
  const parts = content.split(/(\[\d+\])/g);

  return parts.map((part, index) => {
    const match = part.match(/^\[(\d+)\]$/);

    if (!match) {
      return <span key={index}>{part}</span>;
    }

    const number = Number(match[1]);

    const citation = citations.find(
      (item) => item.index === number,
    );

    if (!citation) {
      return <span key={index}>{part}</span>;
    }

    return (
      <button
        key={index}
        type="button"
        onClick={() => onCitationClick(citation)}
        className="mx-0.5 align-super text-xs font-medium text-primary hover:underline"
      >
        [{number}]
      </button>
    );
  });
}