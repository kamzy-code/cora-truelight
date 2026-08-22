import { createVectorQueryTool } from "@mastra/rag";
import { fastembed } from "@mastra/fastembed";
import { knowledgeVectorStore, KNOWLEDGE_BASE_INDEX } from "@/src/mastra/vectorStore";

// Lets the agent itself decide whether a question needs UPSCALE-specific
// context — general-knowledge questions skip retrieval entirely.
export const searchKnowledgeBaseTool = createVectorQueryTool({
  id: "search_knowledge_base",
  description:
    "Search UPSCALE 2026 event documents (schedule, speakers, sessions, logistics) for information relevant to the question. Use this whenever the question could relate to the event; skip it for general-knowledge questions unrelated to UPSCALE.",
  vectorStore: knowledgeVectorStore,
  indexName: KNOWLEDGE_BASE_INDEX,
  model: fastembed,
});
