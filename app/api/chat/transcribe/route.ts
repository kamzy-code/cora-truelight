import { NextResponse } from "next/server";
import { elevenLabsClient, ELEVENLABS_STT_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { isPublicVoiceEnabled } from "@/src/lib/publicChat";

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // ~30s of compressed speech is far below this; bounds worst-case cost/abuse

export async function POST(request: Request) {
  if (!isPublicVoiceEnabled()) {
    return NextResponse.json({ error: "Voice input isn't available right now." }, { status: 503 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "No audio file provided." }, { status: 400 });
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "That recording is too long — please keep it short." }, { status: 413 });
  }

  try {
    const result = await elevenLabsClient.speechToText.convert({ file, modelId: ELEVENLABS_STT_MODEL_ID });
    return NextResponse.json({ text: result.text });
  } catch (error) {
    console.error("POST /api/chat/transcribe: transcription failed:", error);
    return NextResponse.json({ error: "CORA couldn't understand that. Please try again." }, { status: 502 });
  }
}
