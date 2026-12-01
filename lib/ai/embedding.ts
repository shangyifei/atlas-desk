/**
 * Embedding 适配器（OpenAI 兼容协议）
 *
 * 约定：POST {EMBEDDING_BASE_URL}/embeddings
 * 请求：{ model, input: string[] }
 * 响应：{ data: [{ index, embedding: number[] }] }
 *
 * 三个职责：
 * 1. 读配置并校验
 * 2. 分批调用并重试
 * 3. 校验返回维度，防止模型换了却没人发现
 */

const DEFAULT_BATCH_SIZE = 16;
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 30_000;

interface EmbeddingConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  dimensions: number;
}

function readConfig(): EmbeddingConfig {
  const apiKey = process.env.EMBEDDING_API_KEY;
  const baseUrl = process.env.EMBEDDING_BASE_URL;
  const model = process.env.EMBEDDING_MODEL;
  const rawDimensions = process.env.EMBEDDING_DIMENSIONS ?? "2048";
  const dimensions = Number(rawDimensions);

  if (!apiKey) {
    throw new Error("缺少 EMBEDDING_API_KEY，请检查 .env");
  }

  if (!baseUrl) {
    throw new Error("缺少 EMBEDDING_BASE_URL，请检查 .env");
  }

  if (!model) {
    throw new Error("缺少 EMBEDDING_MODEL，请检查 .env");
  }

  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw new Error(`EMBEDDING_DIMENSIONS 不合法：${rawDimensions}`);
  }

  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    model,
    dimensions,
  };
}

export function getEmbeddingDimensions(): number {
  return readConfig().dimensions;
}

interface EmbeddingResponse {
  data?: Array<{ index?: number; embedding?: number[] }>;
}

async function requestEmbeddingBatch(
  texts: string[],
  config: EmbeddingConfig,
): Promise<number[][]> {
  const response = await fetch(`${config.baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      input: texts,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text();

    throw new Error(
      `Embedding 请求失败（HTTP ${response.status}）：${body.slice(0, 500)}`,
    );
  }

  const json = (await response.json()) as EmbeddingResponse;
  const data = json.data;

  if (!Array.isArray(data) || data.length !== texts.length) {
    throw new Error(
      `Embedding 返回数量不匹配：期望 ${texts.length} 条，实际 ${data?.length ?? 0} 条`,
    );
  }

  // 按 index 排序，保证顺序和输入一致。
  const ordered = [...data].sort(
    (left, right) => (left.index ?? 0) - (right.index ?? 0),
  );

  return ordered.map((item, position) => {
    const embedding = item.embedding;

    if (!Array.isArray(embedding)) {
      throw new Error(`第 ${position} 条没有返回 embedding`);
    }

    if (embedding.length !== config.dimensions) {
      throw new Error(
        `维度不匹配：期望 ${config.dimensions}，实际 ${embedding.length}。` +
          "请检查 EMBEDDING_DIMENSIONS 和数据库列定义是否一致",
      );
    }

    return embedding;
  });
}

export async function embedTexts(
  texts: string[],
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new Error("batchSize 必须是正整数");
  }

  const config = readConfig();
  const vectors: number[][] = [];

  for (let start = 0; start < texts.length; start += batchSize) {
    const batch = texts.slice(start, start + batchSize);
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const batchVectors = await requestEmbeddingBatch(batch, config);
        vectors.push(...batchVectors);
        lastError = null;
        break;
      } catch (error) {
        lastError = error;

        if (attempt < MAX_ATTEMPTS) {
          const delay = 300 * 2 ** (attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    if (lastError) {
      throw lastError;
    }
  }

  return vectors;
}

export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);

  if (!vector) {
    throw new Error("embedding 返回为空");
  }

  return vector;
}