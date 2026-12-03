import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { organizations } from "@/db/schema";
import { evaluateQuota } from "@/lib/quota";
import { getMonthlyUsage } from "@/lib/usage";
import {
  searchChunksHybrid,
  type HybridSearchResult,
} from "@/db/access/knowledge";
import { listUserMemberships } from "@/db/access/memberships";
import { withTenantTransaction } from "@/db/tenant";
import { embedText } from "@/lib/ai/embedding";
import { buildChatPrompt, type ChatSource } from "@/lib/chat/prompt";
import { z } from "zod";
import {
  findConversation,
  createConversation,
  loadHistory,
  appendMessage,
} from "@/db/access/chat";
import { hi } from "zod/v4/locales";
import { rewriteQuery } from "@/lib/chat/rewrite";
import { checkRateLimit } from "@/lib/rate-limit";

const CHAT_RATE_LIMIT = 20;
const CHAT_RATE_WINDOW_SECONDS = 60;

// export const runtime = "nodejs";

/** 每次请求解析一次配置，缺变量时给出明确错误 */
function resolveChatModel() {
  const apiKey = process.env.CHAT_API_KEY;
  const baseURL = process.env.CHAT_BASE_URL;
  const modelId = process.env.CHAT_MODEL;

  if (!apiKey || !baseURL || !modelId) {
    throw new Error(
      "缺少 CHAT_API_KEY / CHAT_BASE_URL / CHAT_MODEL，请检查 .env",
    );
  }

  const provider = createOpenAICompatible({
    name: "atlas-chat",
    baseURL,
    apiKey,
  });

  return { model: provider(modelId), modelId };
}

const chatRequestSchema = z.object({
  orgSlug: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(2000),
  conversationId: z.string().uuid().optional(),
});

type ChatRequest = z.infer<typeof chatRequestSchema>;

/** 把引用序列化进响应头（base64，避免中文字符问题） */
function encodeCitations(sources: ChatSource[]): string {
  return Buffer.from(JSON.stringify(sources), "utf8").toString("base64");
}

export async function POST(request: NextRequest): Promise<Response> {
  const rawBody = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: "请求参数不合法" }, { status: 400 });
  }
  const {
    orgSlug,
    message,
    conversationId: requestedConversationId,
  } = parsed.data;
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "未登录" }, { status: 401 });
  }

  const userId = session.user.id;

  // ── 限流：认证之后，因为要按 userId 计数
  const rateLimit = await checkRateLimit(
    `chat:${userId}`,
    CHAT_RATE_LIMIT,
    CHAT_RATE_WINDOW_SECONDS,
  );

  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: `请求过于频繁，请 ${rateLimit.resetSeconds} 秒后重试`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.resetSeconds),
        },
      },
    );
  }
  const memberships = await listUserMemberships(userId);

  const membership = memberships.find(
    (membership) => membership.orgSlug === orgSlug,
  );
  if (!membership) {
    return Response.json({ error: "无权访问该组织" }, { status: 403 });
  }
  const orgId = membership.orgId;
  // ── 配额检查：放在检索之前，超额请求不浪费 embedding 调用
  const quota = await withTenantTransaction(
    { userId, orgId },
    async (transaction) => {
      const [org] = await transaction
        .select({
          limit: organizations.monthlyTokenQuota,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1);

      const usage = await getMonthlyUsage(transaction, orgId);

      return evaluateQuota(usage.totalTokens, org?.limit ?? 1_000_000);
    },
  );

  if (!quota.allowed) {
    return Response.json(
      {
        error: `本月 Token 配额已用尽（${quota.used.toLocaleString()} / ${quota.limit.toLocaleString()}），请联系组织管理员调整配额或等待下月重置`,
      },
      {
        status: 402,
        headers: {
          "X-Quota-Used": String(quota.used),
          "X-Quota-Limit": String(quota.limit),
        },
      },
    );
  }
  const { model, modelId } = resolveChatModel();
  const startedAt = Date.now();

  const prepared = await withTenantTransaction(
    { userId, orgId },
    async (tx) => {
      let conversationId: string;
      if (requestedConversationId) {
        const existing = await findConversation(tx, {
          orgId,
          userId,
          conversationId: requestedConversationId,
        });
        if (!existing) {
          return null;
        }
        conversationId = existing.id;
      } else {
        conversationId = await createConversation(tx, {
          orgId,
          userId,
          title: message,
        });
      }

      const history = await loadHistory(tx, {
        orgId,
        conversationId,
        limit: 12,
      });

      return { conversationId, history };
    },
  );

  if (!prepared) {
    return Response.json({ error: "会话不存在或无权访问" }, { status: 404 });
  }

  const { conversationId, history } = prepared;

  const rewriteEnabled = process.env.ENABLE_QUERY_REWRITE === "true";

  const searchQuery = rewriteEnabled
    ? await rewriteQuery(model, { question: message, history })
    : message;
  console.log(`[chat] 原始问题: ${message}`);
  console.log(`[chat] 检索问题: ${searchQuery}`);

  let embedQuestion: number[] | null = null;

  try {
    embedQuestion = await embedText(message);
  } catch (error) {
    console.warn("embedText 失败，降级为纯关键词搜索", error);
  }

  // ── 6. 事务二：写用户消息 + 检索
  const hitChunks: HybridSearchResult[] = await withTenantTransaction(
    { userId, orgId },
    async (transaction) => {
      await appendMessage(transaction, {
        orgId,
        conversationId,
        role: "user",
        content: message, // 存原始问题
      });

      return searchChunksHybrid(
        transaction,
        orgId,
        searchQuery, // 用改写后的问题检索
        embedQuestion,
        { limit: 5, candidateLimit: 20 },
      );
    },
  );

  //映射资料
  const sources: ChatSource[] = hitChunks.map((chunk, index) => ({
    index: index + 1,
    chunkId: chunk.id,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    chunkIndex: chunk.chunkIndex,
    section: chunk.section,
    score: chunk.score,
    content: chunk.content,
  }));

  const chatPrompt = buildChatPrompt({
    question: message,
    sources,
    history,
  });

  const result = streamText({
    model,
    system: chatPrompt.system,
    messages: chatPrompt.messages,
    temperature: 0.2,
    maxOutputTokens: 800,
    onEnd: async ({ text, usage }) => {
      console.log(text, usage);
      if (!text.trim()) {
        return;
      }
      try {
        await withTenantTransaction({ userId, orgId }, async (tx) => {
          await appendMessage(tx, {
            orgId,
            conversationId,
            role: "assistant",
            content: text,
            citations: sources.map((source) => ({
              chunkId: source.chunkId,
              documentId: source.documentId,
              documentTitle: source.documentTitle,
              chunkIndex: source.chunkIndex,
              section: source.section,
              score: source.score,
              content: source.content.slice(0, 600),
            })),
            model: modelId,
            promptTokens: usage.inputTokens,
            completionTokens: usage.outputTokens,
            latencyMs: Date.now() - startedAt,
          });
        });
      } catch (error) {
        console.error("[chat] 保存回答失败", error);
      }
    },
  });

  return result.toTextStreamResponse({
    headers: {
      "X-Atlas-Citations": encodeCitations(sources),
      "X-Atlas-Conversation": conversationId,
    },
  });
}
