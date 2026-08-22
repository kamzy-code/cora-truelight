/**
 * Data-driven keyboard shortcut map + confirm-required response list.
 * Conference-specific logic stays here, not in the core engine (plan.md §45).
 */

import { getResponseById } from "@/src/cora/ResponseRouter";

export type ShortcutAction =
  | { kind: "quickResponseSlot"; index: number }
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
 *
 * The digit keys bind to a *position* in the current Quick Responses grid,
 * not a fixed response id — the grid is now dynamic (any response or
 * conversation part can be toggled in/out via "Add to Quick Response"), so
 * "1" always plays whatever the operator currently sees as the first quick
 * response, matching what's on screen rather than a hardcoded conference
 * cue that may no longer be flagged as a quick response at all.
 */
export const DEFAULT_SHORTCUTS: Shortcut[] = [
  { key: "1", label: "Quick Response 1", action: { kind: "quickResponseSlot", index: 0 } },
  { key: "2", label: "Quick Response 2", action: { kind: "quickResponseSlot", index: 1 } },
  { key: "3", label: "Quick Response 3", action: { kind: "quickResponseSlot", index: 2 } },
  { key: "4", label: "Quick Response 4", action: { kind: "quickResponseSlot", index: 3 } },
  { key: "5", label: "Quick Response 5", action: { kind: "quickResponseSlot", index: 4 } },
  { key: "6", label: "Quick Response 6", action: { kind: "quickResponseSlot", index: 5 } },
  { key: "7", label: "Quick Response 7", action: { kind: "quickResponseSlot", index: 6 } },
  { key: "8", label: "Quick Response 8", action: { kind: "quickResponseSlot", index: 7 } },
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
