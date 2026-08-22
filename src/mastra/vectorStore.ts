import { LibSQLVector } from "@mastra/libsql";

export const KNOWLEDGE_BASE_INDEX = "knowledge_base";

/** fastembed's bundled model (bge-small-en-v1.5) always produces 384-dim vectors — fixed by the embedding model choice, not configurable. */
export const KNOWLEDGE_BASE_DIMENSION = 384;

/** Separate file from mastra.db (message history) — this one only ever holds document chunks, never conversation data. */
export const knowledgeVectorStore = new LibSQLVector({
  id: "cora-knowledge-base-vector",
  url: "file:./mastra-vectors.db",
});
