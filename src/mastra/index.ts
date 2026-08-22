import { Mastra } from "@mastra/core/mastra";
import { coraLiveAgent } from "@/src/mastra/agent";
import { messageStore } from "@/src/mastra/memory";
import { knowledgeVectorStore } from "@/src/mastra/vectorStore";

export const mastra = new Mastra({
  agents: { cora: coraLiveAgent },
  storage: messageStore,
  vectors: { knowledgeBase: knowledgeVectorStore },
});
