import { Mastra } from "@mastra/core/mastra";
import { coraLiveAgent } from "@/src/mastra/agent";
import { coraPublicAgent } from "@/src/mastra/publicAgent";
import { messageStore } from "@/src/mastra/memory";
import { knowledgeVectorStore } from "@/src/mastra/vectorStore";

export const mastra = new Mastra({
  agents: { cora: coraLiveAgent, coraPublic: coraPublicAgent },
  storage: messageStore,
  vectors: { knowledgeBase: knowledgeVectorStore },
});
