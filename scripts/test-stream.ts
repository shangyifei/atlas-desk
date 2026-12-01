import "dotenv/config";

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { streamText } from "ai";

const apiKey = process.env.CHAT_API_KEY;
const baseURL = process.env.CHAT_BASE_URL;
const modelId = process.env.CHAT_MODEL;

if (!apiKey || !baseURL || !modelId) {
  throw new Error(
    "缺少 CHAT_API_KEY / CHAT_BASE_URL / CHAT_MODEL",
  );
}

const provider = createOpenAICompatible({
  name: "atlas-chat",
  baseURL,
  apiKey,
});

async function main() {
  const started = Date.now();
  let firstTokenAt: number | null = null;
  let text = "";

  const result = streamText({
    model: provider(modelId),
    prompt: "用三句话解释什么是 RAG，不要用列表。",
    temperature: 0.2,
  });

  for await (const chunk of result.textStream) {
    if (firstTokenAt === null) {
      firstTokenAt = Date.now();
      process.stdout.write(
        `\n[首 token 延迟 ${firstTokenAt - started}ms]\n\n`,
      );
    }

    process.stdout.write(chunk);
    text += chunk;
  }

  console.log(
    `\n\n[完成] 总耗时 ${Date.now() - started}ms，输出 ${text.length} 字符`,
  );
}

main().catch((error) => {
  console.error("失败：", error);
  process.exitCode = 1;
});