import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const databaseUrl = process.env.APP_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("缺少 APP_DATABASE_URL");
}

const globalForDb = globalThis as unknown as {
  atlasDbClient?: ReturnType<typeof postgres>;
};

export const dbClient =
  globalForDb.atlasDbClient ??
  postgres(databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.atlasDbClient = dbClient;
}

export const db = drizzle(dbClient, {
  schema,
});