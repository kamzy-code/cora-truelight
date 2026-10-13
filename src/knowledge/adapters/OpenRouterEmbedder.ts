import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { embedMany } from "ai";
import type { Embedder } from "@/src/knowledge/types";

/** Hosted embeddings through OpenRouter (same key as the chat model) — no native runtime, so it works on serverless. */
export class OpenRouterEmbedder implements Embedder {
  readonly id: string;
  private readonly model;

  constructor(
    apiKey: string,
    private readonly modelId: string,
    readonly dimension: number
  ) {
    this.id = `openrouter:${modelId}:${dimension}`;
    this.model = createOpenRouter({ apiKey }).textEmbeddingModel(modelId);
  }

  async embed(texts: string[]): Promise<number[][]> {
    const { embeddings } = await embedMany({ model: this.model, values: texts });
    // A mismatch here would silently corrupt the index — fail loudly with the fix instead.
    if (embeddings.some((e) => e.length !== this.dimension)) {
      throw new Error(`${this.modelId} returned ${embeddings[0]?.length}-dim vectors but KB_EMBED_DIMENSION is ${this.dimension}.`);
    }
    return embeddings;
  }
}
