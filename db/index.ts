import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL to connect to PostgreSQL.");
}

const parsedUrl = URL.parse(databaseUrl);
const isTransactionPooler = parsedUrl?.port === "6543";
const client = postgres(databaseUrl, {
  max: 8,
  ...(isTransactionPooler ? { prepare: false } : {}),
});
export const db = drizzle(client, { schema });
export const closeDatabase = () => client.end();
