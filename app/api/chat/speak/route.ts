import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { elevenLabsClient, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { chatSpeakSchema } from "@/src/lib/schemas";
import { getOrCreateVisitor, isValidAnswerToken } from "@/src/lib/visitor";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";

// Allow up to 60s: an answer (model + knowledge search) or a spoken reply can exceed a serverless host's short default timeout.
export const maxDuration = 60;

/** Voices only CORA's own answers to this visitor (token-checked), returned as raw bytes — nothing is stored. */
export async function POST(request: Request) {
  const parsed = chatSpeakSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request body.");
  }

  // Authenticity before admission: a forged request must not consume rate limit or ElevenLabs budget.
  const visitor = await getOrCreateVisitor();
  if (!isValidAnswerToken(visitor, parsed.data.text, parsed.data.token)) {
    return apiError(403, "FORBIDDEN", "That text can't be spoken.");
  }

  const guard = await getContainer().publicGuard.check(request, "tts", { visitor, cost: parsed.data.text.length });
  if (!guard.ok) return guard.response;

  try {
    const stream = await elevenLabsClient.textToSpeech.convert(ELEVENLABS_VOICE_ID, {
      text: parsed.data.text,
      modelId: ELEVENLABS_MODEL_ID,
      outputFormat: "mp3_44100_128",
    });
    const buffer = Buffer.from(await new Response(stream).arrayBuffer());
    return new NextResponse(buffer, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  } catch (error) {
    logger.error("POST /api/chat/speak: TTS generation failed", error);
    return apiError(502, "UPSTREAM_FAILED", "CORA couldn't speak that answer. You can still read it.");
  }
}
