import { join } from "node:path";
import { getDb } from "@/src/lib/mongodb";
import { intEnv } from "@/src/config/env";
import { FastembedEmbedder } from "@/src/knowledge/adapters/FastembedEmbedder";
import { FileManifestStore } from "@/src/knowledge/adapters/FileManifestStore";
import { MastraVectorIndex } from "@/src/knowledge/adapters/MastraVectorIndex";
import { MongoManifestStore } from "@/src/knowledge/adapters/MongoManifestStore";
import { RecursiveChunker } from "@/src/knowledge/adapters/RecursiveChunker";
import { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";
import { KnowledgeRetriever } from "@/src/knowledge/KnowledgeRetriever";
import type { Embedder, ManifestStore, VectorIndex } from "@/src/knowledge/types";
import { KNOWLEDGE_BASE_INDEX, knowledgeVectorStore } from "@/src/mastra/vectorStore";

export interface Knowledge {
  embedder: Embedder;
  index: VectorIndex;
  manifest: ManifestStore;
  retriever: KnowledgeRetriever;
  createPipeline(log?: (message: string) => void): IngestionPipeline;
}

function buildManifest(): ManifestStore {
  return process.env.INGEST_MANIFEST === "mongo"
    ? new MongoManifestStore(getDb)
    : new FileManifestStore(process.env.INGEST_MANIFEST_PATH ?? join(process.cwd(), ".cora", "ingest-manifest.json"));
}

/**
 * Composition root for the knowledge layer. Embedder and vector store are
 * chosen here from the environment (local by default; hosted in Phase 4.4) —
 * the pipeline, retriever and tools only ever see the interfaces.
 */
function build(): Knowledge {
  const embedder: Embedder = new FastembedEmbedder();
  const index: VectorIndex = new MastraVectorIndex(knowledgeVectorStore, KNOWLEDGE_BASE_INDEX);
  const manifest = buildManifest();
  const retriever = new KnowledgeRetriever(embedder, index, {
    // bge-small cosine scores measured on the real knowledge base: relevant questions 0.64-0.82, irrelevant 0.50-0.59, so 0.62 separates them.
    minScore: Number(process.env.KB_MIN_SCORE ?? 0.62),
    topK: intEnv("KB_TOP_K", 5),
    reviewedBoost: 0.05,
  });
  return {
    embedder,
    index,
    manifest,
    retriever,
    createPipeline: (log) => new IngestionPipeline({ chunker: new RecursiveChunker(), embedder, index, manifest, log }),
  };
}

declare global {
  var _coraKnowledge: Knowledge | undefined;
}

/** Cached on globalThis so Next dev reloads don't reopen the SQLite vector store on every request. */
export function getKnowledge(): Knowledge {
  return (globalThis._coraKnowledge ??= build());
}
