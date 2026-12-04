import { createRequire } from "node:module";

if (process.env.NODE_ENV !== "production") {
  const nextEnv = createRequire(import.meta.url)("@next/env") as typeof import("@next/env");
  nextEnv.loadEnvConfig(process.cwd(), true);
}
await import("./server");
