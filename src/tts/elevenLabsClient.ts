import { ElevenLabsClient, type ElevenLabs } from "@elevenlabs/elevenlabs-js";

const apiKey = process.env.ELEVENLABS_API_KEY;
if (!apiKey) {
  throw new Error("ELEVENLABS_API_KEY is not set — copy .env.example to .env.local and fill it in.");
}

const voiceId = process.env.ELEVENLABS_VOICE_ID;
if (!voiceId) {
  throw new Error("ELEVENLABS_VOICE_ID is not set — copy .env.example to .env.local and fill it in.");
}

export const elevenLabsClient = new ElevenLabsClient({ apiKey });
export const ELEVENLABS_VOICE_ID = voiceId;
export const ELEVENLABS_MODEL_ID = process.env.ELEVENLABS_MODEL_ID ?? "eleven_turbo_v2_5";
export const ELEVENLABS_STT_MODEL_ID = (process.env.ELEVENLABS_STT_MODEL_ID ??
  "scribe_v1") as ElevenLabs.SpeechToTextConvertRequestModelId;
