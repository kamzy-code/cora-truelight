import { NextResponse } from "next/server";
import { liveAiMemory } from "@/src/mastra/memory";
import { LIVE_AI_THREAD, LIVE_AI_RESOURCE } from "@/src/mastra/agent";

/**
 * Rebuilds the operator's chat log from Mastra's own conversation memory —
 * no separate history store exists. Per the locked "reuse memory as-is"
 * decision, this includes rejected/regenerated drafts exactly as the agent
 * recorded them; there's no bookkeeping distinguishing "kept" from
 * "discarded" turns.
 */
export async function GET() {
  try {
    const { messages } = await liveAiMemory.recall({ threadId: LIVE_AI_THREAD, resourceId: LIVE_AI_RESOURCE });

    const chat = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => {
        const flatText = m.content.content;
        const text =
          typeof flatText === "string" && flatText.length > 0
            ? flatText
            : m.content.parts
                .filter((p): p is { type: "text"; text: string } => p.type === "text")
                .map((p) => p.text)
                .join("");
        return {
          role: m.role as "user" | "assistant",
          text,
          createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
        };
      })
      .filter((m) => m.text.length > 0);

    return NextResponse.json({ messages: chat });
  } catch (error) {
    console.error("GET /api/live-ai/history: failed to read memory:", error);
    return NextResponse.json({ error: "Failed to load chat history." }, { status: 502 });
  }
}
