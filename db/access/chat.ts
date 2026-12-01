import { and, desc, eq } from "drizzle-orm";

import {
  conversations,
  messages,
  type StoredCitation,
} from "../schema";
import type { TenantTransaction } from "../tenant";

export interface ConversationRow {
  id: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

/** 新建会话，返回 id */
export async function createConversation(
  transaction: TenantTransaction,
  input: { orgId: string; userId: string; title: string },
): Promise<string> {
  const [row] = await transaction
    .insert(conversations)
    .values({
      orgId: input.orgId,
      userId: input.userId,
      title: input.title.slice(0, 60),
    })
    .returning({ id: conversations.id });

  if (!row) {
    throw new Error("创建会话失败：没有返回 id");
  }

  return row.id;
}

/** 查会话，同时校验它属于当前组织和当前用户 */
export async function findConversation(
  transaction: TenantTransaction,
  input: {
    orgId: string;
    userId: string;
    conversationId: string;
  },
): Promise<ConversationRow | null> {
  const [row] = await transaction
    .select({
      id: conversations.id,
      title: conversations.title,
      createdAt: conversations.createdAt,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(
      and(
        eq(conversations.id, input.conversationId),
        eq(conversations.orgId, input.orgId),
        eq(conversations.userId, input.userId),
      ),
    )
    .limit(1);

  return row ?? null;
}

/** 取最近 N 条历史，返回时按时间正序 */
export async function loadHistory(
  transaction: TenantTransaction,
  input: {
    orgId: string;
    conversationId: string;
    limit?: number;
  },
): Promise<ChatHistoryMessage[]> {
  const limit = input.limit ?? 12;

  const rows = await transaction
    .select({
      role: messages.role,
      content: messages.content,
    })
    .from(messages)
    .where(
      and(
        eq(messages.orgId, input.orgId),
        eq(messages.conversationId, input.conversationId),
      ),
    )
    .orderBy(desc(messages.createdAt))
    .limit(limit);

  // 查的是「最近 N 条」（倒序），交给模型前要正序
  return rows.reverse();
}

interface AppendMessageInput {
  orgId: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  citations?: StoredCitation[];
  model?: string;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
}

/** 追加一条消息，并刷新会话的 updatedAt */
export async function appendMessage(
  transaction: TenantTransaction,
  input: AppendMessageInput,
): Promise<void> {
  await transaction.insert(messages).values({
    orgId: input.orgId,
    conversationId: input.conversationId,
    role: input.role,
    content: input.content,
    citations: input.citations ?? [],
    model: input.model ?? null,
    promptTokens: input.promptTokens ?? null,
    completionTokens: input.completionTokens ?? null,
    latencyMs: input.latencyMs ?? null,
  });

  await transaction
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(
      and(
        eq(conversations.id, input.conversationId),
        eq(conversations.orgId, input.orgId),
      ),
    );
}

/** 会话列表（先不用，但接口留着） */
export async function listConversations(
  transaction: TenantTransaction,
  input: { orgId: string; userId: string; limit?: number },
): Promise<ConversationRow[]> {
  return transaction
    .select({
      id: conversations.id,
      title: conversations.title,
      createdAt: conversations.createdAt,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(
      and(
        eq(conversations.orgId, input.orgId),
        eq(conversations.userId, input.userId),
      ),
    )
    .orderBy(desc(conversations.updatedAt))
    .limit(input.limit ?? 20);
}