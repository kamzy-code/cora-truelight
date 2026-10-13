import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { liveAiMemory } from "@/src/mastra/memory";
import { LIVE_AI_THREAD, LIVE_AI_RESOURCE } from "@/src/mastra/agent";
import { toChatMessages } from "@/src/lib/publicChat";

/**
 * Rebuilds the operator's chat log from Mastra's own conversation memory —
 * no separate history store exists. Per the locked "reuse memory as-is"
 * decision, this includes rejected/regenerated drafts exactly as the agent
 * recorded them; there's no bookkeeping distinguishing "kept" from
 * "discarded" turns.
 */
export async function GET(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  try {
    const { messages } = await liveAiMemory.recall({ threadId: LIVE_AI_THREAD, resourceId: LIVE_AI_RESOURCE });

    const chat = toChatMessages(messages);

    return NextResponse.json({ messages: chat });
  } catch (error) {
    console.error("GET /api/live-ai/history: failed to read memory:", error);
    return NextResponse.json({ error: "Failed to load chat history." }, { status: 502 });
  }
}
