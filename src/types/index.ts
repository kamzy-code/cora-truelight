export type CoraState =
  | "IDLE"
  | "LISTENING"
  | "THINKING"
  | "GENERATING"
  | "SPEAKING"
  | "ERROR";

export type CoraMode = "prerecorded" | "live-ai";

export type ResponseType = "prerecorded" | "generated";

export type ResponseCategory =
  | "general"
  | "introduction"
  | "conference"
  | "create"
  | "speaker"
  | "session"
  | "announcement"
  | "audience-engagement"
  | "entertainment"
  | "transitions"
  | "closing";

export interface CoraResponse {
  id: string;
  title: string;
  category: ResponseCategory;
  type: ResponseType;
  text: string;
  audioUrl?: string;
  /** Operator must confirm before this plays — content-driven, not hardcoded. */
  confirmBeforePlay?: boolean;
  /** Skips the LISTENING/THINKING warm-up beat and speaks immediately — for time-critical cues (e.g. a countdown) where any delay is wrong. */
  instant?: boolean;
  /** Links this response into an ordered Conversation as one of its parts. Absent/null = a standalone response, not part of any conversation. */
  conversationId?: string | null;
  /** Position within its conversation (1, 2, 3...). Meaningless without conversationId. */
  order?: number | null;
  /** Also surface this response in the Quick Responses grid, regardless of whether it's standalone or a conversation part. */
  isQuickResponse?: boolean;
}

/**
 * A named, ordered sequence of audio parts (CoraResponse documents whose
 * conversationId points here) — e.g. a multi-part guest interview played
 * back "Response 1, 2, 3...". Metadata only; parts are queried by
 * conversationId, not embedded, so a response's shape stays identical
 * whether it's standalone or part of a conversation.
 */
export interface Conversation {
  id: string;
  title: string;
  description?: string;
  category: ResponseCategory;
  createdAt: string;
  updatedAt: string;
}

/**
 * TTS output for a Live AI answer. Deliberately never written to disk —
 * `bytes` is the raw audio, kept in memory only for as long as this turn's
 * playback needs it (see PLAY_GENERATED_AUDIO / CoraController's blob: URL
 * handling). Only the answer's *text* is meant to persist anywhere.
 */
export type GeneratedAudio = {
  id: string;
  bytes: ArrayBuffer;
  duration?: number;
  text: string;
};

export interface PlaybackState {
  status: "idle" | "loading" | "playing" | "paused" | "ended" | "error";
  currentTime: number;
  duration: number;
  /** Smoothed 0.0 (silence) - 1.0 (loud) audio level, updated outside React state. */
  audioLevel: number;
}

export type AsyncStatus = "idle" | "pending" | "success" | "error";

export type LiveAiRole = "user" | "assistant";

/** Only meaningful for assistant messages — a user's own message is never "reviewed". */
export type LiveAiReviewStatus = "pending" | "approved" | "rejected";

/**
 * One turn in the Live AI chat log. Assistant messages carry their own
 * review/TTS lifecycle so multiple turns can coexist in history — only the
 * most recent assistant message is ever actionable (Approve/Regenerate/
 * Reject/Play), everything before it is read-only record. `generatedAudio`
 * is transient: per the no-disk-persistence design, it's only ever kept in
 * memory for as long as the current turn needs it, never written anywhere.
 */
export interface LiveAiMessage {
  id: string;
  role: LiveAiRole;
  text: string;
  createdAt: string;
  reviewStatus?: LiveAiReviewStatus;
  ttsStatus?: AsyncStatus;
  generatedAudio?: GeneratedAudio | null;
  hasPlayedOnStage?: boolean;
}

/**
 * "typed" keeps the human-in-loop Approve/Regenerate/Reject/Play flow — the
 * permanent fallback. "conversational" (speech-to-speech) skips approval
 * entirely once wired up (Phase 3.6); both modes share one chat thread —
 * this only changes how a *new* turn behaves, not which messages are shown.
 */
export type LiveAiMode = "typed" | "conversational";

export interface LiveAiState {
  messages: LiveAiMessage[];
  mode: LiveAiMode;
  /** Current text in the chat input box — kept in the store so it survives whatever re-renders happen mid-typing. */
  draftQuestion: string;
  /** Tracks the in-flight ask() call (before the assistant message even exists yet). */
  generationStatus: AsyncStatus;
  error: string | null;
}

export interface OperatorState {
  displayConnected: boolean;
  liveAiAvailable: boolean;
}

export interface CoraError {
  message: string;
  recoverable: boolean;
  source: "audio" | "llm" | "tts" | "system";
}
