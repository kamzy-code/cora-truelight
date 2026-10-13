import { LibSQLVector } from "@mastra/libsql";
import { vectorDbTarget } from "@/src/config/storage";

export const KNOWLEDGE_BASE_INDEX = "knowledge_base";

/** Separate file from mastra.db (message history) — this one only ever holds document chunks, never conversation data. */
export const knowledgeVectorStore = new LibSQLVector({
  id: "cora-knowledge-base-vector",
  ...vectorDbTarget(),
});
