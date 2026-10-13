"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMicCapture } from "@/src/components/chat/useMicCapture";

export interface PublicMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Server-issued proof this text is one of CORA's own answers to this visitor — required to have it spoken (see lib/visitor.ts). */
  speechToken?: string;
}

type BusyPhase = "idle" | "transcribing" | "thinking" | "preparing" | "speaking";
export type PublicPhase = BusyPhase | "listening";

const VOICE_REPLIES_KEY = "cora-public-voice-replies";
const MIC_DEVICE_KEY = "cora-public-mic-device";
// Zero-length WAV: played once inside a user gesture to unlock programmatic playback (Safari/iOS only allow
// play() that was started from a gesture; CORA's reply audio arrives seconds later, long after the click).
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

/**
 * All state for the public chat: the thread, the typed/spoken question flow,
 * and local audio playback. Deliberately independent of the operator/display
 * runtime (coraStore, BroadcastChannel) — here the visitor's own browser is
 * both the microphone and the speaker.
 *
 * Every async flow captures a "run" number; the kill switch (stopAll) bumps
 * it and aborts in-flight fetches, so a late response from a cancelled turn
 * can never resurface (barge-in stays disallowed: nothing new starts until
 * the current turn is done or killed).
 */
export function usePublicChat() {
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [busyPhase, setBusyPhase] = useState<BusyPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);

  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const unlockedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [configRes, historyRes] = await Promise.all([fetch("/api/chat/config"), fetch("/api/chat/history")]);
        if (cancelled) return;
        if (configRes.ok) setVoiceEnabled(Boolean((await configRes.json()).voiceEnabled));
        if (historyRes.ok) {
          const body = await historyRes.json();
          if (!cancelled && Array.isArray(body.messages)) {
            // Never clobber a turn the visitor already started while this loaded.
            setMessages((current) =>
              current.length > 0
                ? current
                : (body.messages as { role: "user" | "assistant"; text: string; speechToken?: string }[]).map((m) => ({
                    id: crypto.randomUUID(),
                    role: m.role,
                    text: m.text,
                    speechToken: m.speechToken,
                  }))
            );
          }
        }
      } catch {
        // Best-effort — the chat simply starts empty with voice hidden.
      }
    })();
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of real external browser state on mount, not derived from props/state
      setVoiceReplies(localStorage.getItem(VOICE_REPLIES_KEY) === "true");
    } catch {
      // Storage unavailable — defaults to off.
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) audioRef.current = new Audio();
    return audioRef.current;
  }, []);

  /** Stops playback and frees the blob URL — pause first, then detach the source, then revoke (revoking a URL the element still references can raise a spurious media error). */
  const releaseAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  const unlockAudio = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    const audio = ensureAudio();
    audio.src = SILENT_WAV;
    audio.play().catch(() => {
      unlockedRef.current = false; // try again on the next gesture
    });
  }, [ensureAudio]);

  const stopAll = useCallback(() => {
    runIdRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    releaseAudio();
    setBusyPhase("idle");
  }, [releaseAudio]);

  useEffect(
    () => () => {
      runIdRef.current++;
      abortRef.current?.abort();
      releaseAudio();
    },
    [releaseAudio]
  );

  const speak = useCallback(
    async (message: PublicMessage, run: number, signal: AbortSignal) => {
      if (!message.speechToken) return;
      setBusyPhase("preparing");
      const res = await fetch("/api/chat/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message.text, token: message.speechToken }),
        signal,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Request failed: ${res.status}`);
      }
      const bytes = await res.arrayBuffer();
      if (runIdRef.current !== run) return;

      releaseAudio();
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      blobUrlRef.current = url;
      const audio = ensureAudio();
      audio.onended = () => {
        if (runIdRef.current !== run) return;
        releaseAudio();
        setBusyPhase("idle");
      };
      audio.onerror = () => {
        if (runIdRef.current !== run) return;
        releaseAudio();
        setBusyPhase("idle");
        setError("Couldn't play the audio. You can still read the answer.");
      };
      audio.src = url;
      setBusyPhase("speaking");
      await audio.play();
    },
    [releaseAudio, ensureAudio]
  );

  const sendQuestion = useCallback(
    async (text: string, speakReply: boolean) => {
      const run = ++runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);
      setDraft("");
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text }]);
      setBusyPhase("thinking");
      try {
        const res = await fetch("/api/chat/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: text }),
          signal: controller.signal,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        if (runIdRef.current !== run) return;

        const reply: PublicMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          text: body.answer,
          speechToken: body.speechToken,
        };
        setMessages((m) => [...m, reply]);
        if (speakReply) {
          await speak(reply, run, controller.signal);
        } else {
          setBusyPhase("idle");
        }
      } catch (err) {
        if (runIdRef.current !== run || isAbortError(err)) return;
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
        setBusyPhase("idle");
      }
    },
    [speak]
  );

  const listenTo = useCallback(
    async (message: PublicMessage) => {
      unlockAudio();
      const run = ++runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);
      try {
        await speak(message, run, controller.signal);
      } catch (err) {
        if (runIdRef.current !== run || isAbortError(err)) return;
        setError(err instanceof Error ? err.message : "Couldn't play the audio.");
        setBusyPhase("idle");
      }
    },
    [speak, unlockAudio]
  );

  const transcribeThenAsk = useCallback(
    async (blob: Blob) => {
      const run = ++runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);
      setBusyPhase("transcribing");
      try {
        const formData = new FormData();
        formData.append("file", blob, "clip.webm");
        const res = await fetch("/api/chat/transcribe", { method: "POST", body: formData, signal: controller.signal });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        if (runIdRef.current !== run) return;
        const text = typeof body.text === "string" ? body.text.trim() : "";
        if (!text) {
          setError("I didn't catch that — please try again.");
          setBusyPhase("idle");
          return;
        }
        void sendQuestion(text, true); // spoken question → spoken answer (speech-to-speech)
      } catch (err) {
        if (runIdRef.current !== run || isAbortError(err)) return;
        setError(err instanceof Error ? err.message : "Couldn't understand that. Please try again.");
        setBusyPhase("idle");
      }
    },
    [sendQuestion]
  );

  const mic = useMicCapture({
    storageKey: MIC_DEVICE_KEY,
    onClip: (blob) => void transcribeThenAsk(blob),
    onError: (message) => setError(message),
  });

  const phase: PublicPhase = mic.isRecording ? "listening" : busyPhase;

  /** Click-to-toggle: start listening → click again to finish and send. While anything else is in flight the same button is the kill switch. */
  const toggleMic = useCallback(async () => {
    unlockAudio();
    if (mic.isRecording) {
      mic.stop();
      return;
    }
    if (busyPhase !== "idle") {
      stopAll();
      return;
    }
    setError(null);
    await mic.start();
  }, [unlockAudio, mic, busyPhase, stopAll]);

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text || phase !== "idle") return;
    unlockAudio();
    void sendQuestion(text, voiceEnabled && voiceReplies);
  }, [draft, phase, unlockAudio, sendQuestion, voiceEnabled, voiceReplies]);

  const toggleVoiceReplies = useCallback(() => {
    setVoiceReplies((current) => {
      const next = !current;
      try {
        localStorage.setItem(VOICE_REPLIES_KEY, String(next));
      } catch {
        // Not remembered next visit — fine.
      }
      return next;
    });
  }, []);

  return {
    messages,
    phase,
    error,
    draft,
    setDraft,
    send,
    voiceEnabled,
    voiceReplies,
    toggleVoiceReplies,
    toggleMic,
    stopAll,
    listenTo,
    micAnalyser: mic.analyser,
  };
}
