import { create } from "zustand";
import { getNextState, type CoraEvent } from "@/src/cora/CoraStateMachine";
import type {
  CoraState,
  CoraMode,
  CoraResponse,
  PlaybackState,
  LiveAiState,
  OperatorState,
  CoraError,
} from "@/src/types";

interface CoraStore {
  coraState: CoraState;
  mode: CoraMode;
  currentResponse: CoraResponse | null;
  currentAudio: { url: string; duration?: number } | null;
  playback: PlaybackState;
  liveAi: LiveAiState;
  operator: OperatorState;
  error: CoraError | null;

  /** Attempt a state machine transition; no-op (besides a console warning) if invalid. */
  send: (event: CoraEvent) => void;
  /** Mirrors an already-validated remote state (from a BroadcastChannel STATE_SYNC) — bypasses local transition validation. */
  applyRemoteState: (coraState: CoraState) => void;
  setCurrentResponse: (response: CoraResponse | null) => void;
  setCurrentAudio: (audio: { url: string; duration?: number } | null) => void;
  setPlayback: (playback: Partial<PlaybackState>) => void;
  setAudioLevel: (level: number) => void;
  setError: (error: CoraError) => void;
  dismissError: () => void;
  setLiveAi: (liveAi: Partial<LiveAiState>) => void;
  resetLiveAi: () => void;
  setOperator: (operator: Partial<OperatorState>) => void;
}

const initialPlayback: PlaybackState = {
  status: "idle",
  currentTime: 0,
  duration: 0,
  audioLevel: 0,
};

const initialLiveAi: LiveAiState = {
  question: "",
  generatedText: "",
  generationStatus: "idle",
  ttsStatus: "idle",
  generatedAudio: null,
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

  send: (event) => {
    const next = getNextState(get().coraState, event);
    if (next === null) {
      console.warn(`CORA: invalid transition "${event.type}" from "${get().coraState}"`);
      return;
    }
    set({ coraState: next });
  },

  applyRemoteState: (coraState) => set({ coraState }),
  setCurrentResponse: (response) => set({ currentResponse: response }),
  setCurrentAudio: (audio) => set({ currentAudio: audio }),
  setPlayback: (playback) => set((s) => ({ playback: { ...s.playback, ...playback } })),
  setAudioLevel: (level) =>
    set((s) => ({ playback: { ...s.playback, audioLevel: level } })),
  setError: (error) => set({ error, coraState: "ERROR" }),
  dismissError: () => set({ error: null }),
  setLiveAi: (liveAi) => set((s) => ({ liveAi: { ...s.liveAi, ...liveAi } })),
  resetLiveAi: () => set({ liveAi: initialLiveAi }),
  setOperator: (operator) => set((s) => ({ operator: { ...s.operator, ...operator } })),
}));
