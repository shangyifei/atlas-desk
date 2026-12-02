import "dotenv/config";

import { ingestionQueue } from "../lib/queue/ingestion";

async function main() {
  const job = await ingestionQueue.add("test", {
    orgId: "00000000-0000-4000-8000-000000000001",
    userId: "10000000-0000-4000-8000-000000000001",
    documentId: "00000000-0000-4000-8000-000000000099",
    documentVersionId: "00000000-0000-4000-8000-000000000098",
  });

  console.log("已入队，job id =", job.id);

  await ingestionQueue.close();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});