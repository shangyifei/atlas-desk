import "dotenv/config";

import { checkRateLimit } from "../lib/rate-limit";

async function main() {
  const limit = 20;
  const identifier = `test:${Date.now()}`;
  let blocked = 0;

  for (let i = 1; i <= 25; i++) {
    const result = await checkRateLimit(
      identifier,
      limit,
      60,
    );

    if (!result.allowed) {
      blocked++;
    }

    console.log(
      `#${String(i).padStart(2, "0")}  ${
        result.allowed ? "✅ 放行" : "❌ 拒绝"
      }  剩余 ${result.remaining}  重试 ${result.resetSeconds}s`,
    );
  }

  console.log(`\n共拒绝 ${blocked} 次（预期 5 次）`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});