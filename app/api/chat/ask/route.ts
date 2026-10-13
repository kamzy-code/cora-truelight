import { NextResponse } from "next/server";
import { mastra } from "@/src/mastra";
import { chatAskSchema } from "@/src/lib/schemas";
import { getOrCreateVisitor, speechTokenFor } from "@/src/lib/visitor";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = chatAskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  const visitor = await getOrCreateVisitor();

  try {
    const agent = mastra.getAgent("coraPublic");
    const result = await agent.generate(parsed.data.question, {
      memory: { thread: visitor.threadId, resource: visitor.resourceId },
      abortSignal: request.signal,
    });
    return NextResponse.json({ answer: result.text, speechToken: speechTokenFor(visitor, result.text) });
  } catch (error) {
    if (request.signal.aborted) return new NextResponse(null, { status: 499 }); // client gave up (kill switch) — nothing to report
    console.error("POST /api/chat/ask: agent generation failed:", error);
    return NextResponse.json(
      { error: "CORA is having trouble answering right now. Please try again in a moment." },
      { status: 502 }
    );
  }
}
