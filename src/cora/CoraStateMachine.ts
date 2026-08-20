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
