"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import type { CoraState, GeneratedAudio, LiveAiMessage, LiveAiMode } from "@/src/types";

interface LiveAiPanelProps {
  displayConnected: boolean;
  sendPlayGeneratedAudio: (audio: GeneratedAudio) => void;
  sendSetState: (state: CoraState) => void;
  /** Broadcasts a real STOP (halts display audio too, not just the visual state) plus the local reset — used instead of a bare sendSetState("IDLE") so an unrelated quick-response or a previous Live AI answer still playing on stage always gets silenced before this panel repurposes coraState. */
  sendStop: () => void;
  /** Broadcasts LISTENING (same command the operator's manual mic button sends) — Conversational mode's own mic reuses it so the display visibly shows CORA listening while capturing audio, not just the operator's own preview. */
  sendListen: () => void;
}

function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function StopSquareIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="5" width="14" height="14" rx="1.5" />
    </svg>
  );
}

const MIC_DEVICE_STORAGE_KEY = "cora-live-ai-mic-device";

/**
 * Live input-level bar sourced from the same MediaStream MediaRecorder is
 * capturing — canvas + requestAnimationFrame, same pattern as CoraWaveform,
 * but a separate minimal implementation rather than reusing that component
 * directly, since CoraWaveform is hard-wired to coraState === "SPEAKING"
 * (audience-facing playback) and this is a distinct concern (confirming the
 * operator's mixer/sound-card input is actually picking up sound).
 */
function MicLevelMeter({ analyser }: { analyser: AnalyserNode | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !analyser) return;

    const primary = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
    const data = new Uint8Array(analyser.frequencyBinCount);
    const width = canvas.width;
    const height = canvas.height;
    let rafId: number;

    function draw() {
      analyser!.getByteTimeDomainData(data);
      let sumSquares = 0;
      for (let i = 0; i < data.length; i++) {
        const normalized = (data[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const level = Math.min(1, Math.sqrt(sumSquares / data.length) * 4); // amplified for visibility

      ctx!.clearRect(0, 0, width, height);
      ctx!.fillStyle = "rgba(255,255,255,0.08)";
      ctx!.fillRect(0, 0, width, height);
      ctx!.fillStyle = primary;
      ctx!.fillRect(0, 0, width * level, height);

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analyser]);

  return <canvas ref={canvasRef} width={140} height={6} className="rounded-full" />;
}

/**
 * Operator-facing chat log for the CORA live agent (design.md Live AI panel).
 * A real running conversation, not a single in-flight card — every turn
 * (typed question + CORA's reply) stays in view. Only the most recent CORA
 * reply is ever actionable; everything before it is read-only history.
 *
 * Two input modes share one chat thread (decision #7): "typed" keeps the
 * human-in-loop Approve/Regenerate/Reject/Play flow below; "conversational"
 * adds mic capture — click-to-toggle recording, transcribed via ElevenLabs
 * Scribe, fed into the same ask() as a typed question would be — but in
 * that mode ask() immediately hands the answer to autoRespond(), which
 * skips the review gate entirely (THINKING -> GENERATING -> played on stage,
 * no clicks). The mode check happens once, at the moment the answer arrives,
 * so switching modes mid-question never leaves a turn half-approved. The
 * mic button doubles as the kill-switch (barge-in stays disallowed — it
 * can't start listening again until CORA's back at IDLE).
 *
 * Approve triggers /api/live-ai/speak (ElevenLabs) and, once audio is ready,
 * a separate "Play on Stage" gesture actually broadcasts it to the display —
 * approving text and committing to speak it out loud are kept as two
 * distinct, deliberate steps.
 *
 * Every review-state change is broadcast to /display via sendSetState (in
 * addition to updating locally) so the audience-facing screen shows CORA
 * thinking/preparing a response live, not just the operator's own preview:
 * asking holds THINKING for as long as the answer sits unapproved — even
 * after the LLM request itself resolves — Approve moves to GENERATING while
 * TTS audio is prepared, and the existing Stop/Listen operator controls
 * double as an "abandon this review" escape hatch back to IDLE/LISTENING
 * (those already broadcast today). "Play on Stage" is a separate, distinct
 * broadcast — display's own playAudioNow takes it from there into SPEAKING,
 * echoed back like any other playback.
 */
export function LiveAiPanel({
  displayConnected,
  sendPlayGeneratedAudio,
  sendSetState,
  sendStop,
  sendListen,
}: LiveAiPanelProps) {
  const messages = useCoraStore((s) => s.liveAi.messages);
  const mode = useCoraStore((s) => s.liveAi.mode);
  const draftQuestion = useCoraStore((s) => s.liveAi.draftQuestion);
  const generationStatus = useCoraStore((s) => s.liveAi.generationStatus);
  const error = useCoraStore((s) => s.liveAi.error);
  const setLiveAi = useCoraStore((s) => s.setLiveAi);
  const appendLiveAiMessage = useCoraStore((s) => s.appendLiveAiMessage);
  const patchLiveAiMessage = useCoraStore((s) => s.patchLiveAiMessage);
  const coraState = useCoraStore((s) => s.coraState);
  const send = useCoraStore((s) => s.send);

  const scrollRef = useRef<HTMLDivElement>(null);

  // Rebuilds the chat log from Mastra's own conversation memory on mount —
  // no separate history store exists (see /api/live-ai/history). Loaded
  // messages are marked settled (approved + already played) regardless of
  // position in the list, since there's no way to know post-refresh whether
  // an old answer was actually approved in its original session — reviewing
  // stale history doesn't make sense, only genuinely new turns should ever
  // show Approve/Regenerate/Reject or a Play button.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/live-ai/history");
        if (!res.ok) return;
        const body = await res.json();
        if (cancelled || !Array.isArray(body.messages)) return;
        if (useCoraStore.getState().liveAi.messages.length > 0) return; // a real turn already started — never clobber it
        for (const m of body.messages as { role: "user" | "assistant"; text: string; createdAt: string }[]) {
          appendLiveAiMessage({
            id: crypto.randomUUID(),
            role: m.role,
            text: m.text,
            createdAt: m.createdAt,
            ...(m.role === "assistant"
              ? { reviewStatus: "approved" as const, ttsStatus: "idle" as const, generatedAudio: null, hasPlayedOnStage: true }
              : {}),
          });
        }
      } catch {
        // Best-effort — the chat just starts empty if history can't be loaded.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appendLiveAiMessage]);

  const enterThinking = useCallback(() => {
    if (useCoraStore.getState().coraState !== "THINKING") {
      sendStop(); // real stop first — silences any unrelated audio still playing on stage
      send({ type: "THINK" });
    }
    sendSetState("THINKING"); // unconditional — cheap to re-send, and self-heals if display missed an earlier one
  }, [sendStop, send, sendSetState]);

  const generateAudio = useCallback(
    async (messageId: string, text: string): Promise<GeneratedAudio | null> => {
      patchLiveAiMessage(messageId, { ttsStatus: "pending" });
      setLiveAi({ error: null });
      try {
        const res = await fetch("/api/live-ai/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `Request failed: ${res.status}`);
        }
        const bytes = await res.arrayBuffer();
        const audio: GeneratedAudio = { id: crypto.randomUUID(), bytes, text };
        patchLiveAiMessage(messageId, { ttsStatus: "success", generatedAudio: audio });
        return audio;
      } catch (err) {
        patchLiveAiMessage(messageId, { ttsStatus: "error" });
        setLiveAi({ error: err instanceof Error ? err.message : "Failed to generate audio." });
        return null;
      }
    },
    [patchLiveAiMessage, setLiveAi]
  );

  /**
   * Conversational mode's no-human-gate path: an answer that just arrived
   * skips straight from THINKING (already entered by ask()) through
   * GENERATING to actually playing on stage, no Approve/Play click. Typed
   * mode never calls this — its answers stay "pending" until the operator
   * acts (see handleApprove/handlePlayOnStage below).
   */
  const autoRespond = useCallback(
    async (messageId: string, text: string) => {
      patchLiveAiMessage(messageId, { reviewStatus: "approved" });
      send({ type: "GENERATE" });
      sendSetState("GENERATING");
      const audio = await generateAudio(messageId, text);
      if (!audio) return; // error already surfaced by generateAudio
      sendPlayGeneratedAudio(audio);
      patchLiveAiMessage(messageId, { hasPlayedOnStage: true });
    },
    [patchLiveAiMessage, send, sendSetState, generateAudio, sendPlayGeneratedAudio]
  );

  const ask = useCallback(
    async (questionText: string) => {
      appendLiveAiMessage({
        id: crypto.randomUUID(),
        role: "user",
        text: questionText,
        createdAt: new Date().toISOString(),
      });
      enterThinking();
      setLiveAi({ generationStatus: "pending", error: null, draftQuestion: "" });
      try {
        const res = await fetch("/api/live-ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: questionText }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        const messageId = crypto.randomUUID();
        // CORA stays THINKING here even though the request resolved — in
        // typed mode it only advances once the operator approves the answer
        // below; in conversational mode autoRespond immediately takes it
        // the rest of the way with no human gate.
        appendLiveAiMessage({
          id: messageId,
          role: "assistant",
          text: body.answer,
          createdAt: new Date().toISOString(),
          reviewStatus: "pending",
          ttsStatus: "idle",
          generatedAudio: null,
          hasPlayedOnStage: false,
        });
        setLiveAi({ generationStatus: "success" });
        if (useCoraStore.getState().liveAi.mode === "conversational") {
          void autoRespond(messageId, body.answer);
        }
      } catch (err) {
        setLiveAi({
          generationStatus: "error",
          error: err instanceof Error ? err.message : "Failed to get an answer.",
        });
      }
    },
    [appendLiveAiMessage, enterThinking, setLiveAi, autoRespond]
  );

  // Conversational mode's capture. isRecording/isTranscribing are pure local
  // UI state: nothing here needs cross-tab sync or to survive a refresh —
  // once transcribed, the result flows into the same ask() typed mode uses.
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micAnalyser, setMicAnalyser] = useState<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const micAudioContextRef = useRef<AudioContext | null>(null);

  const refreshAudioDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioDevices(devices.filter((d) => d.kind === "audioinput"));
    } catch {
      // Enumeration failing just means the picker stays empty — not fatal.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of real external browser state on mount, not derived from props/state
    void refreshAudioDevices();
    try {
      const stored = localStorage.getItem(MIC_DEVICE_STORAGE_KEY);
      if (stored) setSelectedDeviceId(stored);
    } catch {
      // Storage unavailable (private browsing, etc.) — just falls back to "Default microphone".
    }
  }, [refreshAudioDevices]);

  const handleSelectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId);
    try {
      localStorage.setItem(MIC_DEVICE_STORAGE_KEY, deviceId);
    } catch {
      // Not persisted this session — the picker still works, just won't remember next time.
    }
  }, []);

  const teardownRecording = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    if (micAudioContextRef.current) {
      void micAudioContextRef.current.close();
      micAudioContextRef.current = null;
    }
    setMicAnalyser(null);
  }, []);

  useEffect(() => teardownRecording, [teardownRecording]);

  const transcribeAndAsk = useCallback(
    async (blob: Blob) => {
      setIsTranscribing(true);
      setLiveAi({ error: null });
      try {
        const formData = new FormData();
        formData.append("file", blob, "clip.webm");
        const res = await fetch("/api/live-ai/transcribe", { method: "POST", body: formData });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        const text = typeof body.text === "string" ? body.text.trim() : "";
        if (!text) {
          setLiveAi({ error: "Didn't catch that — please try again." });
          return;
        }
        void ask(text);
      } catch (err) {
        setLiveAi({ error: err instanceof Error ? err.message : "Failed to transcribe audio." });
      } finally {
        setIsTranscribing(false);
      }
    },
    [ask, setLiveAi]
  );

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
      });
      streamRef.current = stream;
      void refreshAudioDevices(); // labels are only populated once permission is granted
      try {
        const audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        micAudioContextRef.current = audioCtx;
        setMicAnalyser(analyser);
      } catch {
        // Level meter is cosmetic only — recording still works without it.
      }
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      sendListen(); // visible on /display too, same as the manual mic button
      setLiveAi({ error: null });
    } catch {
      setLiveAi({ error: "Couldn't access the microphone — check permissions and the selected input device." });
    }
  }, [selectedDeviceId, refreshAudioDevices, sendListen, setLiveAi]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "audio/webm" });
      teardownRecording();
      void transcribeAndAsk(blob);
    };
    recorder.stop();
    setIsRecording(false);
    sendStop();
  }, [teardownRecording, transcribeAndAsk, sendStop]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, generationStatus, isRecording, isTranscribing]);

  const handleMicClick = useCallback(() => {
    if (isTranscribing) return;
    if (isRecording) {
      stopRecording();
      return;
    }
    if (coraState !== "IDLE") {
      sendStop(); // kill-switch — something else (or an in-progress conversational turn) is active
      return;
    }
    void startRecording();
  }, [isTranscribing, isRecording, coraState, stopRecording, sendStop, startRecording]);

  const lastMessage: LiveAiMessage | null = messages[messages.length - 1] ?? null;
  const lastIsPendingAssistant = lastMessage?.role === "assistant" && lastMessage.reviewStatus === "pending";
  const lastIsApprovedUnplayed =
    lastMessage?.role === "assistant" && lastMessage.reviewStatus === "approved" && !lastMessage.hasPlayedOnStage;
  const isAsking = generationStatus === "pending";
  const isBusy = isAsking || isTranscribing || lastIsPendingAssistant || lastIsApprovedUnplayed;

  const isSpeaking = coraState === "SPEAKING";

  const handleSend = useCallback(() => {
    const q = draftQuestion.trim();
    if (!q || isBusy) return;
    void ask(q);
  }, [draftQuestion, isBusy, ask]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handleRegenerate = useCallback(() => {
    if (!lastMessage || lastMessage.role !== "assistant") return;
    const priorUser = messages[messages.length - 2];
    if (!priorUser || priorUser.role !== "user") return;
    patchLiveAiMessage(lastMessage.id, { reviewStatus: "rejected" });
    void ask(priorUser.text);
  }, [lastMessage, messages, patchLiveAiMessage, ask]);

  const handleReject = useCallback(() => {
    if (!lastMessage) return;
    sendStop();
    patchLiveAiMessage(lastMessage.id, { reviewStatus: "rejected" });
  }, [lastMessage, sendStop, patchLiveAiMessage]);

  const handleApprove = useCallback(() => {
    if (!lastMessage) return;
    enterThinking(); // no-op if already THINKING; recovers if Stop/Listen moved us elsewhere
    send({ type: "GENERATE" });
    sendSetState("GENERATING");
    patchLiveAiMessage(lastMessage.id, { reviewStatus: "approved" });
    // Re-approving after a Stop/Listen override shouldn't re-bill ElevenLabs
    // for text that's already been generated.
    if (lastMessage.ttsStatus === "success" && lastMessage.generatedAudio) return;
    void generateAudio(lastMessage.id, lastMessage.text);
  }, [lastMessage, enterThinking, send, sendSetState, patchLiveAiMessage, generateAudio]);

  const handlePlayOnStage = useCallback(() => {
    if (!lastMessage?.generatedAudio) return;
    sendPlayGeneratedAudio(lastMessage.generatedAudio);
    patchLiveAiMessage(lastMessage.id, { hasPlayedOnStage: true });
  }, [lastMessage, sendPlayGeneratedAudio, patchLiveAiMessage]);

  const setMode = useCallback((next: LiveAiMode) => setLiveAi({ mode: next }), [setLiveAi]);

  const micBusy = isRecording || isTranscribing || coraState !== "IDLE";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setMode("typed")}
          className="flex-1 rounded border py-1 font-mono text-[9px] uppercase tracking-wide"
          style={{
            borderColor: mode === "typed" ? "var(--color-primary)" : "rgba(255,255,255,0.1)",
            color: mode === "typed" ? "var(--color-primary)" : "var(--color-muted)",
          }}
        >
          Type a Question
        </button>
        <button
          type="button"
          onClick={() => setMode("conversational")}
          className="flex-1 rounded border py-1 font-mono text-[9px] uppercase tracking-wide"
          style={{
            borderColor: mode === "conversational" ? "var(--color-primary)" : "rgba(255,255,255,0.1)",
            color: mode === "conversational" ? "var(--color-primary)" : "var(--color-muted)",
          }}
        >
          Conversational
        </button>
      </div>

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {messages.length === 0 && !isAsking && (
          <p className="text-xs text-muted">Ask CORA a question to get started.</p>
        )}

        {messages.map((message) => {
          const isLast = message.id === lastMessage?.id;
          const isUser = message.role === "user";

          return (
            <div key={message.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
              <div
                className="max-w-[88%] rounded-lg px-3 py-2 text-sm"
                style={
                  isUser
                    ? { background: "rgba(var(--color-primary-rgb), 0.16)" }
                    : { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }
                }
              >
                <p className="whitespace-pre-wrap">{message.text}</p>

                {!isUser && message.reviewStatus === "rejected" && (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-wide text-muted">✗ Rejected</p>
                )}

                {!isUser && isLast && lastIsPendingAssistant && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={handleApprove}
                      className="flex-1 rounded border border-white/10 py-1.5 text-[10px] font-medium uppercase tracking-wide hover:border-primary/60"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      disabled={isAsking}
                      className="flex-1 rounded border border-white/10 py-1.5 text-[10px] font-medium uppercase tracking-wide hover:border-white/30 disabled:opacity-30"
                    >
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      className="flex-1 rounded border border-white/10 py-1.5 text-[10px] font-medium uppercase tracking-wide hover:border-error/60"
                    >
                      Reject
                    </button>
                  </div>
                )}

                {!isUser && isLast && message.reviewStatus === "approved" && (
                  <div className="mt-2 flex flex-col gap-1.5">
                    <p
                      className="font-mono text-[9px] uppercase tracking-wide"
                      style={{ color: "var(--color-primary)" }}
                    >
                      {isSpeaking
                        ? "♪ Speaking on stage…"
                        : message.hasPlayedOnStage
                          ? "✓ Played on stage"
                          : message.ttsStatus === "success"
                            ? "✓ Audio ready"
                            : message.ttsStatus === "error"
                              ? "✗ Audio generation failed"
                              : "Generating audio…"}
                    </p>
                    {message.ttsStatus === "success" && !isSpeaking && (
                      <button
                        type="button"
                        onClick={handlePlayOnStage}
                        disabled={!displayConnected}
                        title={displayConnected ? undefined : "Display not connected"}
                        className="rounded border border-primary/40 py-1.5 text-[10px] font-medium text-primary hover:border-primary/70 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        {message.hasPlayedOnStage ? "Replay" : "Play on Stage"}
                      </button>
                    )}
                    {message.ttsStatus === "error" && (
                      <button
                        type="button"
                        onClick={() => void generateAudio(message.id, message.text)}
                        className="rounded border border-white/10 py-1.5 text-[10px] font-medium hover:border-primary/60"
                      >
                        Retry Audio Generation
                      </button>
                    )}
                  </div>
                )}

                {!isUser && !isLast && message.reviewStatus === "approved" && (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-wide" style={{ color: "var(--color-primary)" }}>
                    {message.hasPlayedOnStage ? "✓ Played on stage" : "✓ Approved"}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {isAsking && (
          <div className="flex justify-start">
            <div
              className="rounded-lg px-3 py-2 text-sm text-muted"
              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
            >
              Thinking…
            </div>
          </div>
        )}

        {isRecording && (
          <div className="flex justify-end">
            <div
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted"
              style={{ background: "rgba(var(--color-primary-rgb), 0.08)" }}
            >
              <span>🎙 Listening…</span>
              <MicLevelMeter analyser={micAnalyser} />
            </div>
          </div>
        )}

        {isTranscribing && (
          <div className="flex justify-end">
            <div
              className="rounded-lg px-3 py-2 text-sm text-muted"
              style={{ background: "rgba(var(--color-primary-rgb), 0.08)" }}
            >
              Transcribing…
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="shrink-0 text-xs" style={{ color: "var(--color-error)" }}>
          {error}
        </p>
      )}

      {mode === "conversational" && (
        <select
          value={selectedDeviceId}
          onChange={(e) => handleSelectDevice(e.target.value)}
          disabled={isRecording}
          className="shrink-0 rounded border border-white/10 bg-white/[0.02] p-1.5 text-[10px] text-muted disabled:opacity-50"
        >
          <option value="">Default microphone</option>
          {audioDevices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
            </option>
          ))}
        </select>
      )}

      <div className="flex shrink-0 gap-2">
        <textarea
          value={draftQuestion}
          onChange={(e) => setLiveAi({ draftQuestion: e.target.value })}
          onKeyDown={handleKeyDown}
          placeholder="Type the audience's question…"
          disabled={isBusy || isRecording}
          rows={1}
          className="w-full resize-none rounded border border-white/10 bg-white/[0.02] p-2 text-sm placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-50"
        />
        {mode === "conversational" && (
          <button
            type="button"
            onClick={handleMicClick}
            disabled={isTranscribing}
            title={isRecording ? "Stop listening" : coraState !== "IDLE" ? "Stop CORA" : "Start listening"}
            className="flex shrink-0 items-center justify-center rounded border px-3 disabled:cursor-not-allowed disabled:opacity-30"
            style={{
              borderColor: micBusy ? "var(--color-error)" : "rgba(255,255,255,0.1)",
              color: micBusy ? "var(--color-error)" : "var(--color-text)",
            }}
          >
            {micBusy ? <StopSquareIcon /> : <MicIcon />}
          </button>
        )}
        <button
          type="button"
          onClick={handleSend}
          disabled={!draftQuestion.trim() || isBusy}
          title="Send"
          className="flex shrink-0 items-center justify-center rounded border border-white/10 px-3 hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-30"
        >
          <SendIcon />
        </button>
      </div>
    </div>
  );
}
