import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { mastra } from "@/src/mastra";
import { LIVE_AI_RESOURCE, LIVE_AI_THREAD } from "@/src/mastra/agent";
import { liveAiAskSchema } from "@/src/lib/schemas";

export async function POST(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = liveAiAskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    const agent = mastra.getAgent("cora");
    const result = await agent.generate(parsed.data.question, {
      memory: { thread: LIVE_AI_THREAD, resource: LIVE_AI_RESOURCE },
      modelSettings: { maxOutputTokens: 600 }, // 2-4 spoken sentences; bounds the cost and the provider's balance check
    });
    return NextResponse.json({ answer: result.text });
  } catch (error) {
    console.error("POST /api/live-ai/ask: agent generation failed:", error);
    return NextResponse.json(
      { error: "CORA couldn't generate an answer — check the Live AI configuration and try again." },
      { status: 502 }
    );
  }
}
