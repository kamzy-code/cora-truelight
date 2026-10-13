import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { chatFeedbackSchema } from "@/src/lib/schemas";
import { getOrCreateVisitor, isValidAnswerToken } from "@/src/lib/visitor";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";

/** "Report a wrong answer". Only CORA's own answers to this visitor can be reported, so it can't be used to inject arbitrary text into the review queue. */
export async function POST(request: Request) {
  const parsed = chatFeedbackSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request body.");
  }

  const visitor = await getOrCreateVisitor();
  if (!isValidAnswerToken(visitor, parsed.data.answer, parsed.data.answerToken)) {
    return apiError(403, "FORBIDDEN", "That answer can't be reported.");
  }

  const { publicGuard, feedbackStore } = getContainer();
  const guard = await publicGuard.check(request, "feedback", { visitor });
  if (!guard.ok) return guard.response;

  try {
    await feedbackStore.add({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      visitorId: visitor.id,
      answer: parsed.data.answer,
      question: parsed.data.question,
      note: parsed.data.note,
      status: "new",
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    logger.error("POST /api/chat/feedback: could not store report", error);
    return apiError(503, "UNAVAILABLE", "We couldn't save your report right now. Please try again later.");
  }
}
