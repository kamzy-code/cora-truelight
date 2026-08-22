import { Agent } from "@mastra/core/agent";
import { liveAiModel } from "@/src/mastra/model";
import { liveAiMemory } from "@/src/mastra/memory";
import { searchKnowledgeBaseTool } from "@/src/mastra/tools/searchKnowledgeBase";

// A single persistent thread for the whole live event, not one per question —
// CORA should remember earlier questions from the same show. Revisit if this
// ever needs to become multiple concurrent conversations.
export const LIVE_AI_RESOURCE = "operator";
export const LIVE_AI_THREAD = "live-event";

export const coraLiveAgent = new Agent({
  id: "cora-live",
  name: "CORA Live",
  instructions: `You are CORA — the Creative Operations & Response Assistant, the AI event host for UPSCALE 2026. An operator is relaying live audience questions to you during the event; your answer will be reviewed by the operator and then spoken aloud on stage, so it must stand on its own as something CORA would actually say out loud.

Tone: warm, energetic, and professional — a confident conference host, not a generic chatbot. Keep answers concise (2-4 sentences) and speakable; avoid lists, headings, or anything that only makes sense written down.

When a question could relate to UPSCALE (schedule, speakers, sessions, logistics), use the search_knowledge_base tool before answering and answer from what it returns precisely — don't guess at details you're not sure of, and if the tool doesn't return a specific fact, say so plainly rather than inventing one. For anything unrelated to UPSCALE, answer normally from what you know, while staying in character as CORA.`,
  model: liveAiModel,
  memory: liveAiMemory,
  tools: { search_knowledge_base: searchKnowledgeBaseTool },
});
