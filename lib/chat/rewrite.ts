import { generateText } from "ai";

import type { ChatHistoryMessage } from "@/db/access/chat";

type GenerateTextModel = Parameters<typeof generateText>[0]["model"];

const REWRITE_SYSTEM = `你是一个检索查询改写器。
任务：根据对话历史，把用户最新的问题改写成一句不依赖上下文、可独立检索的完整问题。

规则：
1. 只输出改写后的问题本身，不要解释，不要加引号。
2. 把代词（它、那、这个、上面提到的）替换成历史里的具体对象。
3. 如果最新问题本身已经完整，原样输出。
4. 不要回答问题，不要补充历史里没有的信息。
5. 用中文，一句话，不超过 60 字。`;

export async function rewriteQuery(
  model: GenerateTextModel,
  input: {
    question: string;
    history: ChatHistoryMessage[];
  },
): Promise<string> {
  // 第一轮没有历史，不需要改写
  if (input.history.length === 0) {
    return input.question;
  }

  const historyText = input.history
    .map((item) =>
      `${item.role === "user" ? "用户" : "助手"}：${item.content}`,
    )
    .join("\n");

  try {
    const { text } = await generateText({
      model,
      system: REWRITE_SYSTEM,
      prompt: `【对话历史】\n${historyText}\n\n【最新问题】\n${input.question}\n\n改写后的问题：`,
      temperature: 0,
    });

    const rewritten = text
      .trim()
      .replace(/^["「『]/, "")
      .replace(/["」』]$/, "");

    if (!rewritten || rewritten.length > 200) {
      return input.question;
    }

    return rewritten;
  } catch (error) {
    console.warn("[chat] 查询改写失败，使用原问题", error);
    return input.question;
  }
}