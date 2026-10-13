"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMicCapture } from "@/src/components/chat/useMicCapture";
import { ApiError, isAbortError, throwIfNotOk } from "@/src/components/public/apiClient";
import { useAnswerPlayer } from "@/src/components/public/useAnswerPlayer";
import { usePublicConfig } from "@/src/components/public/usePublicConfig";

export interface PublicMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Server-issued proof this text is one of CORA's own answers to this visitor — required to have it spoken or reported. */
  answerToken?: string;
}

type BusyPhase = "idle" | "transcribing" | "thinking" | "preparing" | "speaking";
export type PublicPhase = BusyPhase | "listening";

const VOICE_REPLIES_KEY = "cora-public-voice-replies";
const MIC_DEVICE_KEY = "cora-public-mic-device";

/** Codes after which the server's idea of what we may do has changed — re-read the config so the UI follows. */
const CONFIG_STALE_CODES = new Set(["VERIFICATION_REQUIRED", "OFFLINE", "VOICE_UNAVAILABLE"]);

/**
 * Orchestrates the public chat: the thread, the typed/spoken question flow
 * and the kill switch. Capabilities come from usePublicConfig, playback from
 * useAnswerPlayer, capture from useMicCapture — this hook only sequences them.
 * Independent of the operator/display runtime: the visitor's own browser is
 * both the microphone and the speaker.
 *
 * Every async flow captures a "run" number; the kill switch (stopAll) bumps
 * it and aborts in-flight fetches, so a late response from a cancelled turn
 * can never resurface (barge-in stays disallowed: nothing new starts until
 * the current turn is done or killed).
 */
export function usePublicChat() {
  const { config, refresh: refreshConfig } = usePublicConfig();
  const player = useAnswerPlayer();

  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [busyPhase, setBusyPhase] = useState<BusyPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [voiceReplies, setVoiceReplies] = useState(false);
  const [reportedIds, setReportedIds] = useState<ReadonlySet<string>>(new Set());

  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/chat/history");
        if (!res.ok || cancelled) return;
        const body = await res.json();
        if (cancelled || !Array.isArray(body.messages)) return;
        // Never clobber a turn the visitor already started while this loaded.
        setMessages((current) =>
          current.length > 0
            ? current
            : (body.messages as { role: "user" | "assistant"; text: string; answerToken?: string }[]).map((m) => ({
                id: crypto.randomUUID(),
                role: m.role,
                text: m.text,
                answerToken: m.answerToken,
              }))
        );
      } catch {
        // Best-effort — the chat simply starts empty.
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

  useEffect(
    () => () => {
      runIdRef.current++;
      abortRef.current?.abort();
    },
    []
  );

  const beginRun = useCallback(() => {
    const run = ++runIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    return { run, signal: controller.signal };
  }, []);

  const stopAll = useCallback(() => {
    runIdRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    player.stop();
    setBusyPhase("idle");
  }, [player]);

  /** Shared catch-path: ignore cancelled runs, surface a friendly message, resync config if the server changed its mind. */
  const failRun = useCallback(
    (run: number, err: unknown, fallback: string) => {
      if (runIdRef.current !== run || isAbortError(err)) return;
      setError(err instanceof Error ? err.message : fallback);
      setBusyPhase("idle");
      if (err instanceof ApiError && err.code && CONFIG_STALE_CODES.has(err.code)) void refreshConfig();
    },
    [refreshConfig]
  );

  const speak = useCallback(
    async (message: PublicMessage, run: number, signal: AbortSignal) => {
      if (!message.answerToken) return;
      setBusyPhase("preparing");
      const res = await fetch("/api/chat/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message.text, token: message.answerToken }),
        signal,
      });
      await throwIfNotOk(res);
      const bytes = await res.arrayBuffer();
      if (runIdRef.current !== run) return;

      setBusyPhase("speaking");
      await player.play(bytes, {
        onEnded: () => {
          if (runIdRef.current === run) setBusyPhase("idle");
        },
        onError: () => {
          if (runIdRef.current !== run) return;
          setBusyPhase("idle");
          setError("Couldn't play the audio. You can still read the answer.");
        },
      });
    },
    [player]
  );

  const sendQuestion = useCallback(
    async (text: string, speakReply: boolean) => {
      const { run, signal } = beginRun();
      setError(null);
      setDraft("");
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text }]);
      setBusyPhase("thinking");
      try {
        const res = await fetch("/api/chat/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: text }),
          signal,
        });
        await throwIfNotOk(res);
        const body = await res.json();
        if (runIdRef.current !== run) return;

        const reply: PublicMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          text: body.answer,
          answerToken: body.answerToken,
        };
        setMessages((m) => [...m, reply]);
        if (speakReply) await speak(reply, run, signal);
        else setBusyPhase("idle");
      } catch (err) {
        failRun(run, err, "Something went wrong. Please try again.");
      }
    },
    [beginRun, speak, failRun]
  );

  const listenTo = useCallback(
    async (message: PublicMessage) => {
      player.unlock();
      const { run, signal } = beginRun();
      setError(null);
      try {
        await speak(message, run, signal);
      } catch (err) {
        failRun(run, err, "Couldn't play the audio.");
      }
    },
    [player, beginRun, speak, failRun]
  );

  const transcribeThenAsk = useCallback(
    async (blob: Blob) => {
      const { run, signal } = beginRun();
      setError(null);
      setBusyPhase("transcribing");
      try {
        const formData = new FormData();
        formData.append("file", blob, "clip.webm");
        const res = await fetch("/api/chat/transcribe", { method: "POST", body: formData, signal });
        await throwIfNotOk(res);
        const body = await res.json();
        if (runIdRef.current !== run) return;
        const text = typeof body.text === "string" ? body.text.trim() : "";
        if (!text) {
          setError("I didn't catch that — please try again.");
          setBusyPhase("idle");
          return;
        }
        void sendQuestion(text, true); // spoken question → spoken answer (speech-to-speech)
      } catch (err) {
        failRun(run, err, "Couldn't understand that. Please try again.");
      }
    },
    [beginRun, sendQuestion, failRun]
  );

  const mic = useMicCapture({
    storageKey: MIC_DEVICE_KEY,
    onClip: (blob) => void transcribeThenAsk(blob),
    onError: (message) => setError(message),
  });

  const phase: PublicPhase = mic.isRecording ? "listening" : busyPhase;

  /** Click-to-toggle: start listening → click again to finish and send. While anything else is in flight the same button is the kill switch. */
  const toggleMic = useCallback(async () => {
    player.unlock();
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
  }, [player, mic, busyPhase, stopAll]);

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text || phase !== "idle") return;
    player.unlock();
    void sendQuestion(text, config.voiceEnabled && voiceReplies);
  }, [draft, phase, player, sendQuestion, config.voiceEnabled, voiceReplies]);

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

  /** Reports CORA's answer (with the question that prompted it) to the review queue. */
  const reportAnswer = useCallback(
    async (message: PublicMessage) => {
      if (!message.answerToken || reportedIds.has(message.id)) return;
      const index = messages.findIndex((m) => m.id === message.id);
      const question = messages[index - 1]?.role === "user" ? messages[index - 1].text : undefined;
      setReportedIds((ids) => new Set(ids).add(message.id)); // optimistic — reverted on failure
      try {
        const res = await fetch("/api/chat/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: message.text, answerToken: message.answerToken, question }),
        });
        await throwIfNotOk(res);
      } catch (err) {
        setReportedIds((ids) => {
          const next = new Set(ids);
          next.delete(message.id);
          return next;
        });
        setError(err instanceof Error ? err.message : "Couldn't send your report.");
      }
    },
    [messages, reportedIds]
  );

  /** Deletes this visitor's stored conversation (server thread) and clears the screen. */
  const clearConversation = useCallback(async () => {
    stopAll();
    try {
      await throwIfNotOk(await fetch("/api/chat/history", { method: "DELETE" }));
      setMessages([]);
      setReportedIds(new Set());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't clear the conversation.");
    }
  }, [stopAll]);

  return {
    config,
    refreshConfig,
    messages,
    phase,
    error,
    draft,
    setDraft,
    send,
    voiceReplies,
    toggleVoiceReplies,
    toggleMic,
    stopAll,
    listenTo,
    reportAnswer,
    reportedIds,
    clearConversation,
    micAnalyser: mic.analyser,
  };
}
