import { embedMany } from "ai";
import type { Embedder } from "@/src/knowledge/types";

/**
 * Local, key-free embeddings (bge-small-en-v1.5, always 384-dim). Needs a
 * long-running Node host — the native ONNX runtime does not belong on
 * serverless. The module is imported lazily so deployments that use hosted
 * embeddings never load it at all.
 */
export class FastembedEmbedder implements Embedder {
  readonly id = "fastembed:bge-small-en-v1.5";
  readonly dimension = 384;

  async embed(texts: string[]): Promise<number[][]> {
    const { fastembed } = await import("@mastra/fastembed");
    const { embeddings } = await embedMany({ model: fastembed, values: texts });
    return embeddings;
  }
}
