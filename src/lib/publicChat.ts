import type { MastraDBMessage } from "@mastra/core/agent";

/**
 * Public voice (ElevenLabs TTS + Scribe STT) is the one genuinely expensive
 * surface, and the free plan's credits are shared with on-stage event use —
 * so it ships OFF unless explicitly enabled (v1-plan.md §8.2).
 */
export function isPublicVoiceEnabled(): boolean {
  return process.env.PUBLIC_VOICE_ENABLED === "true";
}

/** Flattens Mastra's stored message shape to plain user/assistant text; shared by operator and public history. */
export function toChatMessages(
  messages: MastraDBMessage[]
): { role: "user" | "assistant"; text: string; createdAt: string }[] {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => {
      const flatText = m.content.content;
      const text =
        typeof flatText === "string" && flatText.length > 0
          ? flatText
          : m.content.parts
              .filter((p): p is { type: "text"; text: string } => p.type === "text")
              .map((p) => p.text)
              .join("");
      return {
        role: m.role as "user" | "assistant",
        text,
        createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
      };
    })
    .filter((m) => m.text.length > 0);
}
