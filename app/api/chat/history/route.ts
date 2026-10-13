import { NextResponse } from "next/server";
import { liveAiMemory } from "@/src/mastra/memory";
import { toChatMessages } from "@/src/lib/publicChat";
import { answerTokenFor } from "@/src/lib/visitor";
import { getContainer } from "@/src/server/container";

/** This visitor's own thread only — the thread id comes from the verified cookie, never from the request. */
export async function GET(request: Request) {
  const guard = await getContainer().publicGuard.check(request, "read");
  if (!guard.ok) return guard.response;
  const { visitor } = guard;

  try {
    const { messages } = await liveAiMemory.recall({ threadId: visitor.threadId, resourceId: visitor.resourceId });
    const chat = toChatMessages(messages).map((m) =>
      m.role === "assistant" ? { ...m, answerToken: answerTokenFor(visitor, m.text) } : m
    );
    return NextResponse.json({ messages: chat });
  } catch {
    // A brand-new visitor has no thread yet — an empty history is the right answer, not an error.
    return NextResponse.json({ messages: [] });
  }
}

/** "Clear my conversation": deletes this visitor's thread. Privacy by design — the visitor controls what's kept. */
export async function DELETE(request: Request) {
  const guard = await getContainer().publicGuard.check(request, "read");
  if (!guard.ok) return guard.response;

  try {
    await liveAiMemory.deleteThread(guard.visitor.threadId);
  } catch {
    // Nothing to delete (no thread yet) is the same outcome the visitor wanted.
  }
  return NextResponse.json({ cleared: true });
}
