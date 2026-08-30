import { create } from "zustand";
import { getNextState, type CoraEvent } from "@/src/cora/CoraStateMachine";
import { getAllConversations, getAllResponses } from "@/src/cora/ResponseRouter";
import type {
  CoraState,
  CoraMode,
  CoraResponse,
  Conversation,
  PlaybackState,
  LiveAiState,
  LiveAiMessage,
  OperatorState,
  CoraError,
} from "@/src/types";

export type LibraryStatus = "idle" | "loading" | "ready" | "error";

interface LibraryState {
  responses: CoraResponse[];
  conversations: Conversation[];
  status: LibraryStatus;
}

interface CoraStore {
  coraState: CoraState;
  mode: CoraMode;
  currentResponse: CoraResponse | null;
  currentAudio: { url: string; duration?: number } | null;
  playback: PlaybackState;
  liveAi: LiveAiState;
  operator: OperatorState;
  error: CoraError | null;
  /** Reactive mirror of ResponseRouter's cache — read this from components (QuickResponses, ConversationBrowser); ResponseRouter's own getters stay the source of truth for imperative/non-React lookups (CoraController, CoraConfig). */
  library: LibraryState;

  /** Attempt a state machine transition; no-op (besides a console warning) if invalid. */
  send: (event: CoraEvent) => void;
  /** Mirrors an already-validated remote state (from a BroadcastChannel STATE_SYNC) — bypasses local transition validation. */
  applyRemoteState: (coraState: CoraState) => void;
  /** Forces the local state machine back to IDLE from wherever it is (no-op if already there) — the shared "abandon whatever's happening" escape hatch used by the operator's Stop control and Live AI's review flow alike. */
  forceIdle: () => void;
  setCurrentResponse: (response: CoraResponse | null) => void;
  setCurrentAudio: (audio: { url: string; duration?: number } | null) => void;
  setPlayback: (playback: Partial<PlaybackState>) => void;
  setAudioLevel: (level: number) => void;
  setError: (error: CoraError) => void;
  dismissError: () => void;
  setLiveAi: (liveAi: Partial<Pick<LiveAiState, "draftQuestion" | "generationStatus" | "error" | "mode">>) => void;
  appendLiveAiMessage: (message: LiveAiMessage) => void;
  /** Optimistic per-message patch (review/TTS status, generatedAudio, hasPlayedOnStage) — mirrors patchLibraryResponse's pattern below. */
  patchLiveAiMessage: (id: string, patch: Partial<LiveAiMessage>) => void;
  setOperator: (operator: Partial<OperatorState>) => void;
  setLibrary: (responses: CoraResponse[], conversations: Conversation[]) => void;
  setLibraryStatus: (status: LibraryStatus) => void;
  /** Optimistic local patch of one response in the reactive slice (e.g. the quick-response toggle) — callers own reverting it if the write that triggered it fails. */
  patchLibraryResponse: (id: string, patch: Partial<CoraResponse>) => void;
}

const initialPlayback: PlaybackState = {
  status: "idle",
  currentTime: 0,
  duration: 0,
  audioLevel: 0,
};

const initialLiveAi: LiveAiState = {
  messages: [],
  mode: "typed",
  draftQuestion: "",
  generationStatus: "idle",
  error: null,
};

export const useCoraStore = create<CoraStore>((set, get) => ({
  coraState: "IDLE",
  mode: "prerecorded",
  currentResponse: null,
  currentAudio: null,
  playback: initialPlayback,
  liveAi: initialLiveAi,
  operator: { displayConnected: false, liveAiAvailable: false },
  error: null,
  // Seeded synchronously from ResponseRouter's own bundled-JSON seed, so
  // reactive UI (QuickResponses, AudioLibrary/ConversationBrowser) shows the
  // zero-network baseline immediately too, not just imperative lookups.
  library: { responses: [...getAllResponses()], conversations: getAllConversations(), status: "idle" },

  send: (event) => {
    const next = getNextState(get().coraState, event);
    if (next === null) {
      console.warn(`CORA: invalid transition "${event.type}" from "${get().coraState}"`);
      return;
    }
    set({ coraState: next });
  },

  applyRemoteState: (coraState) => set({ coraState }),
  forceIdle: () => {
    const current = get().coraState;
    if (current === "IDLE") return;
    if (current === "ERROR") get().send({ type: "RESOLVE" });
    else get().send({ type: "STOP" });
  },
  setCurrentResponse: (response) => set({ currentResponse: response }),
  setCurrentAudio: (audio) => set({ currentAudio: audio }),
  setPlayback: (playback) => set((s) => ({ playback: { ...s.playback, ...playback } })),
  setAudioLevel: (level) =>
    set((s) => ({ playback: { ...s.playback, audioLevel: level } })),
  setError: (error) => set({ error, coraState: "ERROR" }),
  dismissError: () => set({ error: null }),
  setLiveAi: (liveAi) => set((s) => ({ liveAi: { ...s.liveAi, ...liveAi } })),
  appendLiveAiMessage: (message) =>
    set((s) => ({ liveAi: { ...s.liveAi, messages: [...s.liveAi.messages, message] } })),
  patchLiveAiMessage: (id, patch) =>
    set((s) => ({
      liveAi: {
        ...s.liveAi,
        messages: s.liveAi.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      },
    })),
  setOperator: (operator) => set((s) => ({ operator: { ...s.operator, ...operator } })),
  setLibrary: (responses, conversations) => set({ library: { responses, conversations, status: "ready" } }),
  setLibraryStatus: (status) => set((s) => ({ library: { ...s.library, status } })),
  patchLibraryResponse: (id, patch) =>
    set((s) => ({
      library: {
        ...s.library,
        responses: s.library.responses.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      },
    })),
}));
