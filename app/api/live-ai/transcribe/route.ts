import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { elevenLabsClient, ELEVENLABS_STT_MODEL_ID } from "@/src/tts/elevenLabsClient";

/** Transcribes a recorded clip (multipart "file" field) via ElevenLabs Scribe. */
export async function POST(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "No audio file provided." }, { status: 400 });
  }

  try {
    const result = await elevenLabsClient.speechToText.convert({
      file,
      modelId: ELEVENLABS_STT_MODEL_ID,
    });
    return NextResponse.json({ text: result.text });
  } catch (error) {
    console.error("POST /api/live-ai/transcribe: transcription failed:", error);
    return NextResponse.json(
      { error: "CORA couldn't understand that — check the ElevenLabs configuration and try again." },
      { status: 502 }
    );
  }
}
