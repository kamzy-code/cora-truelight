import { Agent } from "@mastra/core/agent";
import { getAnnouncements } from "@/src/announcements/container";
import { coraConfig } from "@/src/config/cora";
import { liveAiModel } from "@/src/mastra/model";
import { liveAiMemory } from "@/src/mastra/memory";
import { buildOperatorInstructions } from "@/src/mastra/instructions";
import { searchEventKnowledgeTool } from "@/src/mastra/knowledgeTools";

// A single persistent thread for the whole live event, not one per question —
// CORA should remember earlier questions from the same show. Revisit if this
// ever needs to become multiple concurrent conversations.
export const LIVE_AI_RESOURCE = "operator";
export const LIVE_AI_THREAD = "live-event";

/** The operator-reviewed on-stage agent. Event name comes from config, not from the prompt text. */
export const coraLiveAgent = new Agent({
  id: "cora-live",
  name: "CORA Live",
  instructions: async () => {
    const now = new Date();
    return buildOperatorInstructions({
      now,
      announcements: await getAnnouncements().reader.listActive(now),
      eventName: coraConfig.eventName,
    });
  },
  model: liveAiModel,
  memory: liveAiMemory,
  tools: { search_knowledge_base: searchEventKnowledgeTool },
});
