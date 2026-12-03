import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL to connect to PostgreSQL.");
}

const client = postgres(databaseUrl, { max: 8 });
export const db = drizzle(client, { schema });
export const closeDatabase = () => client.end();
