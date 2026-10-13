import { NextResponse } from "next/server";
import { elevenLabsClient, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { chatSpeakSchema } from "@/src/lib/schemas";
import { isPublicVoiceEnabled } from "@/src/lib/publicChat";
import { getOrCreateVisitor, isValidSpeechToken } from "@/src/lib/visitor";

/** Voices only CORA's own answers to this visitor (token-checked), returned as raw bytes — nothing is stored. */
export async function POST(request: Request) {
  if (!isPublicVoiceEnabled()) {
    return NextResponse.json({ error: "Voice replies aren't available right now." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = chatSpeakSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  const visitor = await getOrCreateVisitor();
  if (!isValidSpeechToken(visitor, parsed.data.text, parsed.data.token)) {
    return NextResponse.json({ error: "That text can't be spoken." }, { status: 403 });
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
    console.error("POST /api/chat/speak: TTS generation failed:", error);
    return NextResponse.json({ error: "CORA couldn't speak that answer. You can still read it." }, { status: 502 });
  }
}
