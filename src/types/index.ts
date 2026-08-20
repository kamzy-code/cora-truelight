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

export interface Guest {
  id: string;
  name: string;
  title?: string;
  organization?: string;
  bio?: string;
  achievements?: string[];
  introductionAudio?: string;
}

export interface Session {
  id: string;
  title: string;
  speakerIds: string[];
  startTime: string;
  endTime: string;
  location?: string;
}

export interface EventConfig {
  name: string;
  year: number;
  theme: string;
  description: string;
  venue?: string;
  sessions: Session[];
}

export type GeneratedAudio = {
  id: string;
  url: string;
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

export interface LiveAiState {
  question: string;
  generatedText: string;
  generationStatus: AsyncStatus;
  ttsStatus: AsyncStatus;
  generatedAudio: GeneratedAudio | null;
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
