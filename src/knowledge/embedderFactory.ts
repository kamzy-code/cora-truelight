import type { EnvLike } from "@/src/config/env";
import { FastembedEmbedder } from "@/src/knowledge/adapters/FastembedEmbedder";
import { OpenRouterEmbedder } from "@/src/knowledge/adapters/OpenRouterEmbedder";
import type { Embedder } from "@/src/knowledge/types";

export const DEFAULT_HOSTED_MODEL = "openai/text-embedding-3-small";
export const DEFAULT_HOSTED_DIMENSION = 1536;

/**
 * `KB_EMBEDDER=fastembed` (default): local, free, needs a long-running host.
 * `KB_EMBEDDER=openrouter`: hosted — required on serverless. Switching changes
 * the vector dimension, so the index must be rebuilt (`knowledge:sync -- --rebuild`).
 */
export function createEmbedder(env: EnvLike = process.env): Embedder {
  if (env.KB_EMBEDDER === "openrouter") {
    if (!env.OPENROUTER_API_KEY) throw new Error("KB_EMBEDDER=openrouter needs OPENROUTER_API_KEY.");
    return new OpenRouterEmbedder(
      env.OPENROUTER_API_KEY,
      env.KB_EMBED_MODEL || DEFAULT_HOSTED_MODEL,
      Number(env.KB_EMBED_DIMENSION) || DEFAULT_HOSTED_DIMENSION
    );
  }
  return new FastembedEmbedder();
}
