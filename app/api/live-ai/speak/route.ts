import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { elevenLabsClient, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { liveAiSpeakSchema } from "@/src/lib/schemas";

/**
 * Returns raw audio bytes directly — nothing is ever written to disk. The
 * client already knows the answer's text (it sent it) and mints its own id,
 * so there's nothing else worth putting in a JSON envelope; the response
 * body *is* the audio.
 */
export async function POST(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = liveAiSpeakSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    const stream = await elevenLabsClient.textToSpeech.convert(ELEVENLABS_VOICE_ID, {
      text: parsed.data.text,
      modelId: ELEVENLABS_MODEL_ID,
      outputFormat: "mp3_44100_128",
    });
    const buffer = Buffer.from(await new Response(stream).arrayBuffer());

    return new NextResponse(buffer, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  } catch (error) {
    console.error("POST /api/live-ai/speak: TTS generation failed:", error);
    return NextResponse.json(
      { error: "CORA couldn't generate audio for this answer — check the ElevenLabs configuration and try again." },
      { status: 502 }
    );
  }
}
