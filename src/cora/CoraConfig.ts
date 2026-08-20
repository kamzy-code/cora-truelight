/**
 * Data-driven keyboard shortcut map + confirm-required response list.
 * Conference-specific logic stays here, not in the core engine (plan.md §45).
 */

import { getResponseById } from "@/src/cora/ResponseRouter";

export type ShortcutAction =
  | { kind: "playResponse"; responseId: string }
  | { kind: "playPause" }
  | { kind: "stop" }
  | { kind: "liveAi" };

export interface Shortcut {
  key: string;
  label: string;
  action: ShortcutAction;
}

/**
 * Default shortcut map. Keys are lowercased `KeyboardEvent.key` values.
 * Remappable later via operator settings.
 */
export const DEFAULT_SHORTCUTS: Shortcut[] = [
  { key: "1", label: "CORA Introduction", action: { kind: "playResponse", responseId: "cora-introduction" } },
  { key: "2", label: "About UPSCALE", action: { kind: "playResponse", responseId: "about-upscale" } },
  { key: "3", label: "Introduce CREATE", action: { kind: "playResponse", responseId: "introduce-create" } },
  { key: "4", label: "Next Session", action: { kind: "playResponse", responseId: "next-session" } },
  { key: "5", label: "Guest 1", action: { kind: "playResponse", responseId: "guest-001" } },
  { key: "6", label: "Guest 2", action: { kind: "playResponse", responseId: "guest-002" } },
  { key: "7", label: "Announcement", action: { kind: "playResponse", responseId: "announcement-001" } },
  { key: "8", label: "Closing", action: { kind: "playResponse", responseId: "closing" } },
  { key: " ", label: "Play / Pause", action: { kind: "playPause" } },
  { key: "escape", label: "Stop", action: { kind: "stop" } },
  { key: "l", label: "Live AI", action: { kind: "liveAi" } },
];

/**
 * Response IDs that require operator confirmation before playback (§37).
 * Driven by data, not hardcoded conference logic.
 */
export function needsConfirmation(responseId: string): boolean {
  return getResponseById(responseId)?.confirmBeforePlay ?? false;
}
