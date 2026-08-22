import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { elevenLabsClient, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID } from "@/src/tts/elevenLabsClient";
import { liveAiSpeakSchema } from "@/src/lib/schemas";

// Same directory convention as prerecorded responses (public/audio/**) —
// already covered by .gitignore's /public/audio/* pattern, so generated
// files never get committed.
const GENERATED_AUDIO_DIR = join(process.cwd(), "public", "audio", "generated");

export async function POST(request: Request) {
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

    const id = randomUUID();
    await mkdir(GENERATED_AUDIO_DIR, { recursive: true });
    await writeFile(join(GENERATED_AUDIO_DIR, `${id}.mp3`), buffer);

    return NextResponse.json({ id, url: `/audio/generated/${id}.mp3`, text: parsed.data.text });
  } catch (error) {
    console.error("POST /api/live-ai/speak: TTS generation failed:", error);
    return NextResponse.json(
      { error: "CORA couldn't generate audio for this answer — check the ElevenLabs configuration and try again." },
      { status: 502 }
    );
  }
}
