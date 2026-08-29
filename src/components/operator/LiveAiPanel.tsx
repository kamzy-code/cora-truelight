"use client";

import { useCallback, useEffect, useRef } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import type { CoraState, GeneratedAudio, LiveAiMessage } from "@/src/types";

interface LiveAiPanelProps {
  displayConnected: boolean;
  sendPlayGeneratedAudio: (audio: GeneratedAudio) => void;
  sendSetState: (state: CoraState) => void;
  /** Broadcasts a real STOP (halts display audio too, not just the visual state) plus the local reset — used instead of a bare sendSetState("IDLE") so an unrelated quick-response or a previous Live AI answer still playing on stage always gets silenced before this panel repurposes coraState. */
  sendStop: () => void;
}

function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

/**
 * Operator-facing chat log for the CORA live agent (design.md Live AI panel).
 * A real running conversation, not a single in-flight card — every turn
 * (typed question + CORA's reply) stays in view. Only the most recent CORA
 * reply is ever actionable; everything before it is read-only history.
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
export function LiveAiPanel({ displayConnected, sendPlayGeneratedAudio, sendSetState, sendStop }: LiveAiPanelProps) {
  const messages = useCoraStore((s) => s.liveAi.messages);
  const draftQuestion = useCoraStore((s) => s.liveAi.draftQuestion);
  const generationStatus = useCoraStore((s) => s.liveAi.generationStatus);
  const error = useCoraStore((s) => s.liveAi.error);
  const setLiveAi = useCoraStore((s) => s.setLiveAi);
  const appendLiveAiMessage = useCoraStore((s) => s.appendLiveAiMessage);
  const patchLiveAiMessage = useCoraStore((s) => s.patchLiveAiMessage);
  const coraState = useCoraStore((s) => s.coraState);
  const send = useCoraStore((s) => s.send);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, generationStatus]);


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
        // CORA stays THINKING here even though the request resolved — it
        // only advances once the operator approves the answer below.
        appendLiveAiMessage({
          id: crypto.randomUUID(),
          role: "assistant",
          text: body.answer,
          createdAt: new Date().toISOString(),
          reviewStatus: "pending",
          ttsStatus: "idle",
          generatedAudio: null,
          hasPlayedOnStage: false,
        });
        setLiveAi({ generationStatus: "success" });
      } catch (err) {
        setLiveAi({
          generationStatus: "error",
          error: err instanceof Error ? err.message : "Failed to get an answer.",
        });
      }
    },
    [appendLiveAiMessage, enterThinking, setLiveAi]
  );

  const generateAudio = useCallback(
    async (messageId: string, text: string) => {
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
        patchLiveAiMessage(messageId, {
          ttsStatus: "success",
          generatedAudio: { id: crypto.randomUUID(), bytes, text } satisfies GeneratedAudio,
        });
      } catch (err) {
        patchLiveAiMessage(messageId, { ttsStatus: "error" });
        setLiveAi({ error: err instanceof Error ? err.message : "Failed to generate audio." });
      }
    },
    [patchLiveAiMessage, setLiveAi]
  );

  const lastMessage: LiveAiMessage | null = messages[messages.length - 1] ?? null;
  const lastIsPendingAssistant = lastMessage?.role === "assistant" && lastMessage.reviewStatus === "pending";
  const lastIsApprovedUnplayed =
    lastMessage?.role === "assistant" && lastMessage.reviewStatus === "approved" && !lastMessage.hasPlayedOnStage;
  const isAsking = generationStatus === "pending";
  const isBusy = isAsking || lastIsPendingAssistant || lastIsApprovedUnplayed;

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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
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
      </div>

      {error && (
        <p className="shrink-0 text-xs" style={{ color: "var(--color-error)" }}>
          {error}
        </p>
      )}

      <div className="flex shrink-0 gap-2">
        <textarea
          value={draftQuestion}
          onChange={(e) => setLiveAi({ draftQuestion: e.target.value })}
          onKeyDown={handleKeyDown}
          placeholder="Type the audience's question…"
          disabled={isBusy}
          rows={1}
          className="w-full resize-none rounded border border-white/10 bg-white/[0.02] p-2 text-sm placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-50"
        />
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
