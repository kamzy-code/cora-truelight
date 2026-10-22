import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { mastra } from "@/src/mastra";
import { chatAskSchema } from "@/src/lib/schemas";
import { answerTokenFor } from "@/src/lib/visitor";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";

// Allow up to 60s: an answer (model + knowledge search) or a spoken reply can exceed a serverless host's short default timeout.
export const maxDuration = 60;
const MAX_ANSWER_TOKENS = 600;
export async function POST(request: Request) {
  const parsed = chatAskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request body.");
  }

  const guard = await getContainer().publicGuard.check(request, "chat");
  if (!guard.ok) return guard.response;
  const { visitor } = guard;

  try {
    const result = await mastra.getAgent("coraPublic").generate(parsed.data.question, {
      memory: { thread: visitor.threadId, resource: visitor.resourceId },
      abortSignal: request.signal,
      // Answers are 2-4 spoken sentences. Capping the length bounds the cost of any single answer and stops the model
      // reserving a huge allowance (the provider checks the balance against the maximum, not the actual use).
      modelSettings: { maxOutputTokens: MAX_ANSWER_TOKENS },
    });
    return NextResponse.json({ answer: result.text, answerToken: answerTokenFor(visitor, result.text) });
  } catch (error) {
    if (request.signal.aborted) return new NextResponse(null, { status: 499 }); // client gave up (kill switch) — nothing to report
    logger.error("POST /api/chat/ask: agent generation failed", error);
    return apiError(502, "UPSTREAM_FAILED", "CORA is having trouble answering right now. Please try again in a moment.");
  }
}
