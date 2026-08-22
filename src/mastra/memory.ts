import { Memory } from "@mastra/memory";
import { LibSQLStore } from "@mastra/libsql";

/** Message history only — no semantic recall (that needs its own vector index + embedder, which the RAG knowledge base already covers for document retrieval; conversation-level semantic recall is a separate concern we're deliberately not taking on yet). */
export const messageStore = new LibSQLStore({
  id: "cora-live-ai-storage",
  url: "file:./mastra.db",
});

export const liveAiMemory = new Memory({
  storage: messageStore,
  options: { lastMessages: 20 },
});
