import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { elevenLabsClient, ELEVENLABS_STT_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";

// Allow up to 60s: an answer (model + knowledge search) or a spoken reply can exceed a serverless host's short default timeout.
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // ~30s of compressed speech is far below this; bounds worst-case cost/abuse

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof Blob) || file.size === 0) return apiError(400, "BAD_REQUEST", "No audio file provided.");
  if (file.size > MAX_AUDIO_BYTES) {
    return apiError(413, "PAYLOAD_TOO_LARGE", "That recording is too long — please keep it short.");
  }

  const guard = await getContainer().publicGuard.check(request, "stt");
  if (!guard.ok) return guard.response;

  try {
    const result = await elevenLabsClient.speechToText.convert({ file, modelId: ELEVENLABS_STT_MODEL_ID });
    return NextResponse.json({ text: result.text });
  } catch (error) {
    logger.error("POST /api/chat/transcribe: transcription failed", error);
    return apiError(502, "UPSTREAM_FAILED", "CORA couldn't understand that. Please try again.");
  }
}
