import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import type { KnowledgeRetriever } from "@/src/knowledge/KnowledgeRetriever";

const NOT_FOUND =
  "Nothing relevant was found in the knowledge base. If the question is about Truelight Glory House, its people, events, schedule, venue or contact details: do NOT guess or answer from memory — say you are not sure and suggest contacting the Truelight team. If the question is actually general and unrelated to the church, ignore this and answer it normally.";
const FOUND =
  "Answer ONLY from these passages. If they conflict, prefer passages marked reviewed:true, and say details are being confirmed if they still disagree. If the person asked for directions, a link or where to find something and a passage contains a link, include that full link in your answer.";

/** The agent's only window onto church facts. Thin adapter: all ranking/gating lives in KnowledgeRetriever. */
export function createSearchKnowledgeTool(retriever: KnowledgeRetriever, description: string) {
  return createTool({
    id: "search_knowledge_base",
    description,
    inputSchema: z.object({ query: z.string().describe("What to look up — a short, specific search phrase.") }),
    execute: async ({ query }) => {
      const passages = await retriever.search(query);
      if (passages.length === 0) return { found: false as const, instruction: NOT_FOUND };
      return {
        found: true as const,
        instruction: FOUND,
        passages: passages.map((p) => ({ source: p.title, url: p.url ?? null, reviewed: p.reviewed, text: p.text })),
      };
    },
  });
}
