import type { CoraResponse, CoraState, GeneratedAudio, PlaybackState } from "@/src/types";

const CHANNEL_NAME = "cora";

export type BroadcastSource = "operator" | "display";

export type BroadcastMessage =
  | { type: "PLAY_RESPONSE"; responseId: string; source: "operator" }
  | { type: "PLAY_GENERATED_AUDIO"; audio: GeneratedAudio; source: "operator" }
  | { type: "SET_STATE"; state: CoraState; source: "operator" }
  | { type: "PAUSE"; source: "operator" }
  | { type: "RESUME"; source: "operator" }
  | { type: "STOP"; source: "operator" }
  | { type: "LIBRARY_UPDATED"; source: "operator" }
  | {
      type: "STATE_SYNC";
      payload: { coraState: CoraState; playback: PlaybackState; currentResponse: CoraResponse | null };
      source: "display";
    }
  | { type: "ERROR"; message: string; recoverable: boolean; source: "display" }
  | { type: "PING"; source: BroadcastSource }
  | { type: "PONG"; source: BroadcastSource };

/**
 * SSR-safe factory — BroadcastChannel doesn't exist server-side, and older
 * browsers may lack it entirely. Returns null in either case; callers should
 * degrade gracefully (each tab still works standalone without cross-tab sync).
 */
export function createCoraChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  return new BroadcastChannel(CHANNEL_NAME);
}
