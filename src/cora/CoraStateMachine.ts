import type { CoraState } from "@/src/types";

export type CoraEvent =
  | { type: "LISTEN" }
  | { type: "THINK" }
  | { type: "GENERATE" }
  | { type: "SPEAK" }
  | { type: "RESOLVE" }
  | { type: "STOP" }
  | { type: "ERROR" };

const transitions: Record<CoraState, Partial<Record<CoraEvent["type"], CoraState>>> = {
  IDLE: {
    LISTEN: "LISTENING",
    // Live AI enters straight into THINKING when the operator hits "Ask" —
    // there's no audio cue to "listen" for, unlike a manually-triggered mic.
    THINK: "THINKING",
    SPEAK: "SPEAKING",
    GENERATE: "GENERATING",
    ERROR: "ERROR",
  },
  LISTENING: {
    THINK: "THINKING",
    STOP: "IDLE",
    ERROR: "ERROR",
  },
  THINKING: {
    RESOLVE: "IDLE",
    // The prerecorded warm-up beat (LISTENING -> THINKING) resolves straight
    // to SPEAKING instead of round-tripping through IDLE — there's no
    // generation step for content that already exists on disk.
    SPEAK: "SPEAKING",
    // Live AI: stays THINKING for as long as the LLM answer sits unapproved
    // (even after the request itself resolves) and only advances once the
    // operator approves it, at which point TTS generation would begin.
    GENERATE: "GENERATING",
    STOP: "IDLE",
    ERROR: "ERROR",
  },
  GENERATING: {
    RESOLVE: "IDLE",
    SPEAK: "SPEAKING",
    STOP: "IDLE",
    ERROR: "ERROR",
  },
  SPEAKING: {
    RESOLVE: "IDLE",
    STOP: "IDLE",
    ERROR: "ERROR",
  },
  ERROR: {
    RESOLVE: "IDLE",
  },
};

/** Pure transition lookup. Returns null if the event is not valid from the current state. */
export function getNextState(current: CoraState, event: CoraEvent): CoraState | null {
  return transitions[current][event.type] ?? null;
}
