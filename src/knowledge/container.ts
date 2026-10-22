import { join } from "node:path";
import { getDb } from "@/src/lib/mongodb";
import { floatEnv, intEnv } from "@/src/config/env";
import { createEmbedder } from "@/src/knowledge/embedderFactory";
import { FileManifestStore } from "@/src/knowledge/adapters/FileManifestStore";
import { MastraVectorIndex } from "@/src/knowledge/adapters/MastraVectorIndex";
import { MongoManifestStore } from "@/src/knowledge/adapters/MongoManifestStore";
import { KindAwareChunker } from "@/src/knowledge/adapters/KindAwareChunker";
import { MarkdownSectionChunker } from "@/src/knowledge/adapters/MarkdownSectionChunker";
import { RecursiveChunker } from "@/src/knowledge/adapters/RecursiveChunker";
import { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";
import { KnowledgeRetriever } from "@/src/knowledge/KnowledgeRetriever";
import { GithubDispatchTrigger, LocalSyncTrigger, UnavailableSyncTrigger, type SyncTrigger } from "@/src/knowledge/sync/SyncTrigger";
import { buildSources } from "@/src/knowledge/sources/factory";
import type { Embedder, ManifestStore, VectorIndex } from "@/src/knowledge/types";
import { KNOWLEDGE_BASE_INDEX, knowledgeVectorStore } from "@/src/mastra/vectorStore";

export interface Knowledge {
  embedder: Embedder;
  index: VectorIndex;
  manifest: ManifestStore;
  retriever: KnowledgeRetriever;
  syncTrigger: SyncTrigger;
  createPipeline(log?: (message: string) => void): IngestionPipeline;
}

/** Scores are specific to the embedding model: measured local (bge-small) relevant 0.64-0.82 / irrelevant 0.50-0.59; hosted (text-embedding-3-small) relevant ~0.5 / irrelevant ~0.06. Run `npm run knowledge:calibrate` and set KB_MIN_SCORE for your real data. */
const LOCAL_DEFAULT_MIN_SCORE = 0.62;
const HOSTED_DEFAULT_MIN_SCORE = 0.35;

function buildChunker() {
  const recursive = new RecursiveChunker();
  return new KindAwareChunker({ reviewed: new MarkdownSectionChunker(new RecursiveChunker(300, 30)) }, recursive);
}

function buildManifest(): ManifestStore {
  return process.env.INGEST_MANIFEST === "mongo"
    ? new MongoManifestStore(getDb)
    : new FileManifestStore(process.env.INGEST_MANIFEST_PATH ?? join(process.cwd(), ".cora", "ingest-manifest.json"));
}

/** CI dispatch when configured (serverless); in-process when a website checkout is present (VPS/laptop); otherwise unavailable. */
function buildSyncTrigger(createPipeline: () => IngestionPipeline): SyncTrigger {
  const { SYNC_GITHUB_REPO: repo, SYNC_GITHUB_TOKEN: token, WEBSITE_REPO_PATH: repoPath } = process.env;
  if (repo && token) return new GithubDispatchTrigger(repo, token);
  if (repoPath) return new LocalSyncTrigger(createPipeline, () => buildSources());
  return new UnavailableSyncTrigger();
}

/**
 * Composition root for the knowledge layer. Embedder and vector store are
 * chosen here from the environment (local by default; hosted in Phase 4.4) —
 * the pipeline, retriever and tools only ever see the interfaces.
 */
function build(): Knowledge {
  const embedder: Embedder = createEmbedder();
  const index: VectorIndex = new MastraVectorIndex(knowledgeVectorStore, KNOWLEDGE_BASE_INDEX);
  const manifest = buildManifest();
  const retriever = new KnowledgeRetriever(embedder, index, {
    // bge-small cosine scores measured on the real knowledge base: relevant questions 0.64-0.82, irrelevant 0.50-0.59, so 0.62 separates them.
    minScore: floatEnv("KB_MIN_SCORE", embedder.id.startsWith("openrouter") ? HOSTED_DEFAULT_MIN_SCORE : LOCAL_DEFAULT_MIN_SCORE),
    topK: intEnv("KB_TOP_K", 5),
    reviewedBoost: 0.05,
    reservedReviewed: 3,
  });
  const createPipeline = (log?: (message: string) => void) =>
    new IngestionPipeline({ chunker: buildChunker(), embedder, index, manifest, log });
  return { embedder, index, manifest, retriever, syncTrigger: buildSyncTrigger(createPipeline), createPipeline };
}

declare global {
  var _coraKnowledge: Knowledge | undefined;
}

/** Cached on globalThis so Next dev reloads don't reopen the SQLite vector store on every request. */
export function getKnowledge(): Knowledge {
  return (globalThis._coraKnowledge ??= build());
}
