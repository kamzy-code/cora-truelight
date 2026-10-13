import { Agent } from "@mastra/core/agent";
import { getAnnouncements } from "@/src/announcements/container";
import { liveAiModel } from "@/src/mastra/model";
import { liveAiMemory } from "@/src/mastra/memory";
import { buildPublicInstructions } from "@/src/mastra/instructions";
import { searchChurchKnowledgeTool } from "@/src/mastra/knowledgeTools";

/**
 * The public-facing CORA: no operator in the loop, so grounding and honesty
 * are the only safeguards on what gets said. Instructions are rebuilt for every
 * request (today's date + live announcements); memory is the same store as the
 * operator agent but every visitor gets their own thread (see lib/visitor.ts).
 */
export const coraPublicAgent = new Agent({
  id: "cora-public",
  name: "CORA Public",
  instructions: async () => {
    const now = new Date();
    return buildPublicInstructions({ now, announcements: await getAnnouncements().reader.listActive(now) });
  },
  model: liveAiModel,
  memory: liveAiMemory,
  tools: { search_knowledge_base: searchChurchKnowledgeTool },
});
