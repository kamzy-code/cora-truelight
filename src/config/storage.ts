import type { EnvLike } from "@/src/config/env";
export interface LibsqlTarget {
  url: string;
  authToken?: string;
}

/**
 * Local SQLite files by default (laptop / VPS). Point the URL at a hosted
 * libSQL database — e.g. Turso: `libsql://<db>.turso.io` + an auth token —
 * and the same code runs on serverless hosts that have no persistent disk.
 * Conversation memory and the vector index are separate databases on purpose.
 */
export function memoryDbTarget(env: EnvLike = process.env): LibsqlTarget {
  return { url: env.MEMORY_DB_URL || "file:./mastra.db", authToken: env.MEMORY_DB_TOKEN || undefined };
}

export function vectorDbTarget(env: EnvLike = process.env): LibsqlTarget {
  return { url: env.KB_VECTOR_URL || "file:./mastra-vectors.db", authToken: env.KB_VECTOR_TOKEN || undefined };
}
