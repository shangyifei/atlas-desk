"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  uploadDocument,
  type UploadState,
} from "@/lib/actions/documents";
import type { SpaceRow } from "@/db/access/knowledge";

const initialState: UploadState = { status: "idle" };

export function UploadForm({
  orgSlug,
  spaces,
}: {
  orgSlug: string;
  spaces: SpaceRow[];
}) {
  const [state, formAction, pending] = useActionState(
    uploadDocument,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="orgSlug" value={orgSlug} />

      <div className="space-y-2">
        <Label htmlFor="spaceId">导入到知识空间</Label>

        <select
          id="spaceId"
          name="spaceId"
          required
          defaultValue={spaces[0]?.id ?? ""}
          className="h-9 w-full rounded-lg border bg-transparent px-3 text-sm"
        >
          {spaces.map((space) => (
            <option key={space.id} value={space.id}>
              {space.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="file">Markdown 文件</Label>

        <input
          id="file"
          name="file"
          type="file"
          required
          accept=".md,.markdown,.mdx,.txt,text/markdown,text/plain"
          className="block w-full rounded-lg border px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm"
        />

        <p className="text-xs text-muted-foreground">
          单个文件不超过 10MB，目前支持 Markdown 与纯文本。
        </p>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "正在导入..." : "上传并导入"}
      </Button>

      {state.status !== "idle" && state.message ? (
        <p
          role="status"
          className={
            state.status === "success"
              ? "text-sm text-emerald-600"
              : "text-sm text-destructive"
          }
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}