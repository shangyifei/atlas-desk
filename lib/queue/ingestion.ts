import { Queue } from "bullmq";

import { getRedisConnectionOptions } from "./connection";

export const INGESTION_QUEUE = "ingestion";

export interface IngestionJobData {
  orgId: string;
  userId: string;
  documentId: string;
  documentVersionId: string;
}

export const ingestionQueue = new Queue<IngestionJobData>(
  INGESTION_QUEUE,
  {
    connection: getRedisConnectionOptions(),
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    },
  },
);