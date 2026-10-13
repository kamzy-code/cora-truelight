import { NextResponse } from "next/server";
import { liveAiMemory } from "@/src/mastra/memory";
import { toChatMessages } from "@/src/lib/publicChat";
import { getOrCreateVisitor, speechTokenFor } from "@/src/lib/visitor";

/** This visitor's own thread only — the thread id comes from the verified cookie, never from the request. */
export async function GET() {
  const visitor = await getOrCreateVisitor();
  try {
    const { messages } = await liveAiMemory.recall({ threadId: visitor.threadId, resourceId: visitor.resourceId });
    const chat = toChatMessages(messages).map((m) =>
      m.role === "assistant" ? { ...m, speechToken: speechTokenFor(visitor, m.text) } : m
    );
    return NextResponse.json({ messages: chat });
  } catch {
    // A brand-new visitor has no thread yet — an empty history is the right answer, not an error.
    return NextResponse.json({ messages: [] });
  }
}
