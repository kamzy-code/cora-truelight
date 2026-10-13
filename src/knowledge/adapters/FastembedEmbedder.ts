import { embedMany } from "ai";
import { fastembed } from "@mastra/fastembed";
import type { Embedder } from "@/src/knowledge/types";

/** Local, key-free embeddings (bge-small-en-v1.5, always 384-dim). Needs a long-running Node host — not serverless. */
export class FastembedEmbedder implements Embedder {
  readonly id = "fastembed:bge-small-en-v1.5";
  readonly dimension = 384;

  async embed(texts: string[]): Promise<number[][]> {
    const { embeddings } = await embedMany({ model: fastembed, values: texts });
    return embeddings;
  }
}
