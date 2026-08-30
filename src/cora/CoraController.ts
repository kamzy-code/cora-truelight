"use client";

import { useEffect, useRef, useState } from "react";
import { AudioManager } from "@/src/audio/AudioManager";
import { useCoraStore } from "@/src/store/coraStore";
import { getResponseById, getAllResponses, getAllConversations, refetchLibrary } from "@/src/cora/ResponseRouter";
import { useLibraryHydration } from "@/src/cora/useLibraryHydration";
import { createCoraChannel, type BroadcastMessage } from "@/src/cora/broadcastChannel";
import type { CoraResponse } from "@/src/types";

const LISTEN_DURATION_MS = 250;
const THINK_DURATION_MS = 300;
// Held longer when THINKING follows a manually-triggered LISTENING (mic
// button) — a deliberate, operator-paced beat rather than the brief
// automatic one on a plain quick-response click.
const MANUAL_THINK_DURATION_MS = 1000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Imperative glue living in the display tab: owns the single AudioManager
 * instance, drives the state machine off real playback events, executes
 * BroadcastChannel commands from the operator tab, and mirrors its own state
 * back over the channel (STATE_SYNC/ERROR) so the operator can reflect it.
 */
export function useCoraController() {
  useLibraryHydration();

  const [audioManager] = useState(() => new AudioManager());
  const [channel] = useState(() => createCoraChannel());
  // Bumped on every new play/stop command so an in-flight LISTEN/THINK warm-up
  // sequence can detect it's been superseded and bail out instead of barging
  // in with a stale SPEAK after a newer command already moved things on.
  const playTokenRef = useRef(0);
  // Live-AI generated audio arrives as raw bytes (no file ever hits disk —
  // see the no-persistence design), so playing it means building a
  // temporary blob: URL. Tracked here so every teardown path (natural end,
  // Stop, or a new play command superseding it) can revoke it — AudioPlayer
  // .stop() only fires a native "pause" event (indistinguishable from a
  // real Pause the operator might Resume from), so revocation can't be
  // driven by listening for one event; it has to happen at every place
  // playback is torn down or replaced.
  const currentBlobUrlRef = useRef<string | null>(null);
  function releaseCurrentBlobUrl(): void {
    if (currentBlobUrlRef.current) {
      URL.revokeObjectURL(currentBlobUrlRef.current);
      currentBlobUrlRef.current = null;
    }
  }
  // Must start false on both server and client's first render — probing is
  // browser-only (would crash SSR) and must run after mount, or the server
  // HTML and the client's pre-hydration render would disagree (hydration
  // mismatch) if we tried to compute the real value up front.
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  const send = useCoraStore((s) => s.send);
  const setError = useCoraStore((s) => s.setError);
  const setPlayback = useCoraStore((s) => s.setPlayback);
  const setCurrentResponse = useCoraStore((s) => s.setCurrentResponse);
  const applyRemoteState = useCoraStore((s) => s.applyRemoteState);
  const setLibrary = useCoraStore((s) => s.setLibrary);
  const coraState = useCoraStore((s) => s.coraState);
  const playback = useCoraStore((s) => s.playback);
  const currentResponse = useCoraStore((s) => s.currentResponse);
  const error = useCoraStore((s) => s.error);

  useEffect(() => {
    const offEnded = audioManager.on("ended", () => {
      releaseCurrentBlobUrl();
      setPlayback({ status: "ended" });
      send({ type: "RESOLVE" });
    });
    const offError = audioManager.on("error", () => {
      setError({ message: "Audio playback failed.", recoverable: true, source: "audio" });
    });
    // "playing" status is driven by the native `play` event, but "paused"/
    // "idle" are set explicitly at their call sites (pausePlayback/
    // stopPlayback below) rather than from the native `pause` event — that
    // event fires asynchronously, so on stop() it can arrive after (and
    // silently overwrite) the "idle" status we just set.
    const offPlay = audioManager.on("play", () => setPlayback({ status: "playing" }));
    const offTimeUpdate = audioManager.on("timeupdate", () =>
      setPlayback({ currentTime: audioManager.getCurrentTime() })
    );

    return () => {
      offEnded();
      offError();
      offPlay();
      offTimeUpdate();
      releaseCurrentBlobUrl();
      audioManager.destroy();
    };
  }, [audioManager, send, setError, setPlayback]);

  // Commands arriving over BroadcastChannel are NOT a trusted user gesture,
  // so a plain browser tab that's never been directly clicked can keep its
  // AudioContext permanently suspended, silently failing every play attempt
  // (surfaces as an ERROR state). Probe once after mount — client-only, safe
  // to touch window/AudioContext here. Some environments (OBS's embedded
  // Browser Source) already permit audio with no gesture at all, coming
  // back "running" immediately, so we skip ever showing a prompt there. A
  // plain browser tab comes back "suspended" and needs one real click.
  useEffect(() => {
    if (audioManager.probeAudioContextState() === "running") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of real external browser state on mount, not derived from props/state
      setAudioUnlocked(true);
    }
  }, [audioManager]);

  function unlockAudio(): void {
    audioManager.unlockAudioContext();
    setAudioUnlocked(true);
  }

  /** Loads + plays a URL and transitions straight to SPEAKING — no warm-up beat. Used for live-AI generated audio (already went through real LISTENING/THINKING/GENERATING) and `instant` responses. */
  async function playAudioNow(audioUrl: string, token: number): Promise<void> {
    releaseCurrentBlobUrl(); // this new play may itself set a fresh one right after returning
    try {
      send({ type: "SPEAK" });
      await audioManager.load(audioUrl);
      if (playTokenRef.current !== token) return; // superseded by a newer command
      setPlayback({ duration: audioManager.getDuration() });
      await audioManager.play();
    } catch {
      if (playTokenRef.current === token) {
        setError({ message: "Audio playback failed.", recoverable: true, source: "audio" });
      }
    }
  }

  /**
   * Plays a prerecorded response. Unless `instant`, CORA visibly "registers
   * the cue" first — a brief LISTENING -> THINKING beat (design.md: should
   * feel alive/intelligent, not like pressing play on a media clip) — while
   * the audio loads in the background, so the pause is doing real work
   * rather than being pure theater stacked on top of load time.
   *
   * If the operator already put CORA into LISTENING manually (the mic
   * button), that's respected instead of being reset: skip the brief
   * automatic listen wait (we're already listening) and hold THINKING for a
   * full second — a deliberate, operator-paced beat — before speaking.
   */
  async function playResponse(response: CoraResponse): Promise<void> {
    if (!response.audioUrl) return;
    releaseCurrentBlobUrl(); // this play may be superseding generated audio still in flight
    const token = ++playTokenRef.current;

    // Must run synchronously, before any await, to stay inside the caller's
    // trusted user-gesture window — see AudioManager.unlockAudioContext.
    // Note: commands arriving over BroadcastChannel are NOT a user gesture,
    // so autoplay may still be blocked until the display tab's own
    // click-to-enable overlay unlocks it (Task 2.4 hardening).
    audioManager.unlockAudioContext();

    const wasManuallyListening = useCoraStore.getState().coraState === "LISTENING";

    if (!wasManuallyListening && useCoraStore.getState().coraState !== "IDLE") {
      audioManager.stop();
      send({ type: "STOP" }); // clean base so rapid re-clicks always restart cleanly
    }
    setCurrentResponse(response);
    setPlayback({ status: "loading" });

    if (response.instant) {
      if (wasManuallyListening) send({ type: "STOP" }); // playAudioNow expects IDLE/GENERATING, not LISTENING
      await playAudioNow(response.audioUrl, token);
      return;
    }

    try {
      const loadPromise = audioManager.load(response.audioUrl);

      if (wasManuallyListening) {
        send({ type: "THINK" });
        await Promise.all([wait(MANUAL_THINK_DURATION_MS), loadPromise]);
      } else {
        send({ type: "LISTEN" });
        await wait(LISTEN_DURATION_MS);
        if (playTokenRef.current !== token) return;

        send({ type: "THINK" });
        await Promise.all([wait(THINK_DURATION_MS), loadPromise]);
      }
      if (playTokenRef.current !== token) return;

      setPlayback({ duration: audioManager.getDuration() });
      send({ type: "SPEAK" });
      await audioManager.play();
    } catch {
      if (playTokenRef.current === token) {
        setError({ message: "Audio playback failed.", recoverable: true, source: "audio" });
      }
    }
  }

  function stopPlayback(): void {
    playTokenRef.current++; // cancel any in-flight warm-up sequence
    audioManager.stop();
    releaseCurrentBlobUrl();
    setPlayback({ status: "idle", currentTime: 0 });
    send({ type: "STOP" });
  }

  function pausePlayback(): void {
    audioManager.pause();
    setPlayback({ status: "paused" });
  }

  function resumePlayback(): void {
    audioManager.unlockAudioContext();
    void audioManager.play();
  }

  // Execute commands arriving from the operator tab.
  useEffect(() => {
    if (!channel) return;
    const ch = channel;

    function onMessage(event: MessageEvent<BroadcastMessage>) {
      const message = event.data;
      if (message.source !== "operator") return;

      switch (message.type) {
        case "PLAY_RESPONSE": {
          const response = getResponseById(message.responseId);
          if (response) void playResponse(response);
          break;
        }
        case "PLAY_GENERATED_AUDIO": {
          // No file ever exists for this on disk — it arrives as raw bytes
          // and only ever lives as a temporary blob: URL for the duration
          // of this playback (see currentBlobUrlRef's teardown handling).
          const objectUrl = URL.createObjectURL(new Blob([message.audio.bytes], { type: "audio/mpeg" }));
          void playAudioNow(objectUrl, ++playTokenRef.current);
          currentBlobUrlRef.current = objectUrl;
          break;
        }
        case "SET_STATE":
          applyRemoteState(message.state);
          break;
        case "PAUSE":
          pausePlayback();
          break;
        case "RESUME":
          resumePlayback();
          break;
        case "STOP":
          stopPlayback();
          break;
        case "PING":
          ch.postMessage({ type: "PONG", source: "display" } satisfies BroadcastMessage);
          break;
        case "LIBRARY_UPDATED":
          refetchLibrary()
            .then(() => setLibrary(getAllResponses() as CoraResponse[], getAllConversations()))
            .catch((err) => console.error("Failed to refresh library after LIBRARY_UPDATED:", err));
          break;
      }
    }

    ch.addEventListener("message", onMessage);
    return () => ch.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers close over the latest audioManager/store setters via the outer hook scope, not reactive state that should retrigger this subscription
  }, [channel]);

  // Mirror local state back to the operator tab.
  useEffect(() => {
    channel?.postMessage({
      type: "STATE_SYNC",
      payload: { coraState, playback, currentResponse },
      source: "display",
    } satisfies BroadcastMessage);
  }, [channel, coraState, playback, currentResponse]);

  useEffect(() => {
    if (!error) return;
    channel?.postMessage({
      type: "ERROR",
      message: error.message,
      recoverable: error.recoverable,
      source: "display",
    } satisfies BroadcastMessage);
  }, [channel, error]);

  // Deliberately never channel.close(): `channel` is a long-lived singleton
  // (useState) that must survive React's dev-mode effect double-invocation
  // (mount -> cleanup -> mount). Closing it in a cleanup permanently kills
  // it while the same object reference keeps being reused on remount — any
  // later postMessage() throws InvalidStateError forever after (the same
  // failure mode AudioPlayer.destroy() had with native listeners; see its
  // comment). The channel is simply garbage collected once dereferenced.

  return {
    audioManager,
    playResponse,
    stopPlayback,
    pausePlayback,
    resumePlayback,
    audioUnlocked,
    unlockAudio,
  };
}
