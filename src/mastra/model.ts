import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Live AI (unlike the prerecorded path) is explicitly allowed to depend on
// the internet — see plan.md §3.1. This throws eagerly at import time,
// which is safe here specifically because src/mastra/** is only ever
// imported from Live-AI routes, never from the core prerecorded/library
// code path, so a missing key can only ever fail a Live AI request, not the
// rest of the app.
const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  throw new Error("OPENROUTER_API_KEY is not set — copy .env.example to .env.local and fill it in.");
}

const openrouter = createOpenRouter({ apiKey });

/** Swappable by env var alone — cost/latency tuning across OpenRouter's model catalog needs no code change. */
export const liveAiModel = openrouter(process.env.LIVE_AI_MODEL ?? "openai/gpt-4o-mini");
