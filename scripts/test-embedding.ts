import "dotenv/config";

async function main() {
  const baseUrl = process.env.EMBEDDING_BASE_URL;
  const apiKey = process.env.EMBEDDING_API_KEY;
  const model = process.env.EMBEDDING_MODEL;

  if (!baseUrl || !apiKey || !model) {
    throw new Error(
      "缺少 EMBEDDING_BASE_URL / EMBEDDING_API_KEY / EMBEDDING_MODEL",
    );
  }

  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      input: "企业版默认包含每月 10,000 次问答",
    }),
  });

  const json = await res.json();

  console.log("HTTP status:", res.status);
  console.log("模型名:", json.model);
  console.log("维度:", json.data?.[0]?.embedding?.length);
  console.log("前 5 个数字:", json.data?.[0]?.embedding?.slice(0, 5));

  if (!res.ok) {
    console.log("错误详情:", JSON.stringify(json, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});