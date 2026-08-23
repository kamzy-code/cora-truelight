"use client";

import { useCallback, useState } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import type { CoraState, GeneratedAudio } from "@/src/types";

interface LiveAiPanelProps {
  displayConnected: boolean;
  sendPlayGeneratedAudio: (audio: GeneratedAudio) => void;
  sendSetState: (state: CoraState) => void;
  /** Broadcasts a real STOP (halts display audio too, not just the visual state) plus the local reset — used instead of a bare sendSetState("IDLE") so an unrelated quick-response or a previous Live AI answer still playing on stage always gets silenced before this panel repurposes coraState. */
  sendStop: () => void;
}

/**
 * Operator-typed Q&A against the CORA live agent (design.md Live AI panel).
 * Ask/Regenerate hit /api/live-ai/ask, which runs the same persistent
 * event-long thread every time; Approve triggers /api/live-ai/speak
 * (ElevenLabs) and, once audio is ready, a separate "Play on Stage" gesture
 * actually broadcasts it to the display — approving text and committing to
 * speak it out loud are kept as two distinct, deliberate steps.
 *
 * Every review-state change is broadcast to /display via sendSetState (in
 * addition to updating locally) so the audience-facing screen shows CORA
 * thinking/preparing a response live, not just the operator's own preview:
 * asking holds THINKING for as long as the answer sits unapproved — even
 * after the LLM request itself resolves — Approve moves to GENERATING while
 * TTS audio is prepared, and the existing Stop/Listen operator controls
 * double as an "abandon this review" escape hatch back to IDLE/LISTENING
 * (those already broadcast today), which the UI below reacts to
 * automatically since "approved" is derived from coraState rather than
 * tracked separately. "Play on Stage" is a separate, distinct broadcast —
 * display's own playAudioNow takes it from there into SPEAKING, echoed back
 * like any other playback.
 */
export function LiveAiPanel({ displayConnected, sendPlayGeneratedAudio, sendSetState, sendStop }: LiveAiPanelProps) {
  const question = useCoraStore((s) => s.liveAi.question);
  const generatedText = useCoraStore((s) => s.liveAi.generatedText);
  const generationStatus = useCoraStore((s) => s.liveAi.generationStatus);
  const ttsStatus = useCoraStore((s) => s.liveAi.ttsStatus);
  const generatedAudio = useCoraStore((s) => s.liveAi.generatedAudio);
  const error = useCoraStore((s) => s.liveAi.error);
  const setLiveAi = useCoraStore((s) => s.setLiveAi);
  const resetLiveAi = useCoraStore((s) => s.resetLiveAi);
  const coraState = useCoraStore((s) => s.coraState);
  const send = useCoraStore((s) => s.send);
  // Once this answer has actually been sent to the stage, the review step is
  // done — coraState alone can't tell "never played" apart from "played and
  // now back to IDLE" (both look the same once playback ends), so this is
  // tracked separately and cleared whenever a fresh answer starts.
  const [hasPlayedOnStage, setHasPlayedOnStage] = useState(false);

  const enterThinking = useCallback(() => {
    if (useCoraStore.getState().coraState !== "THINKING") {
      sendStop(); // real stop first — silences any unrelated audio still playing on stage
      send({ type: "THINK" });
    }
    sendSetState("THINKING"); // unconditional — cheap to re-send, and self-heals if display missed an earlier one
  }, [sendStop, send, sendSetState]);

  const ask = useCallback(
    async (q: string) => {
      enterThinking();
      setHasPlayedOnStage(false);
      setLiveAi({
        generationStatus: "pending",
        error: null,
        generatedText: "",
        ttsStatus: "idle",
        generatedAudio: null,
      });
      try {
        const res = await fetch("/api/live-ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        // CORA stays THINKING here even though the request resolved — it
        // only advances once the operator approves the answer below.
        setLiveAi({ generatedText: body.answer, generationStatus: "success" });
      } catch (err) {
        setLiveAi({
          generationStatus: "error",
          error: err instanceof Error ? err.message : "Failed to get an answer.",
        });
      }
    },
    [enterThinking, setLiveAi]
  );

  const generateAudio = useCallback(
    async (text: string) => {
      setLiveAi({ ttsStatus: "pending", error: null });
      try {
        const res = await fetch("/api/live-ai/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed: ${res.status}`);
        setLiveAi({
          ttsStatus: "success",
          generatedAudio: { id: body.id, url: body.url, text: body.text } satisfies GeneratedAudio,
        });
      } catch (err) {
        setLiveAi({
          ttsStatus: "error",
          error: err instanceof Error ? err.message : "Failed to generate audio.",
        });
      }
    },
    [setLiveAi]
  );

  const isPending = generationStatus === "pending";
  const hasAnswer = generationStatus === "success" && generatedText.length > 0;
  // Approval is a state-machine transition, not separately tracked — pressing
  // the operator's existing Stop/Listen controls while reviewing falls back
  // out of "approved" automatically, since those force coraState elsewhere.
  const isApproved = coraState === "GENERATING" || coraState === "SPEAKING";
  const isSpeaking = coraState === "SPEAKING";

  const handleAsk = useCallback(() => {
    const q = question.trim();
    if (!q || isPending) return;
    void ask(q);
  }, [question, isPending, ask]);

  const handleRegenerate = useCallback(() => {
    const q = question.trim();
    if (!q) return;
    void ask(q);
  }, [question, ask]);

  const handleReject = useCallback(() => {
    sendStop();
    setHasPlayedOnStage(false);
    setLiveAi({ generatedText: "", generationStatus: "idle", error: null, ttsStatus: "idle", generatedAudio: null });
  }, [sendStop, setLiveAi]);

  const handleApprove = useCallback(() => {
    enterThinking(); // no-op if already THINKING; recovers if Stop/Listen moved us elsewhere
    send({ type: "GENERATE" });
    sendSetState("GENERATING");
    // Re-approving after a Stop/Listen override shouldn't re-bill ElevenLabs
    // for text that's already been generated.
    const { ttsStatus: currentTtsStatus, generatedAudio: currentAudio } = useCoraStore.getState().liveAi;
    if (currentTtsStatus === "success" && currentAudio) return;
    void generateAudio(generatedText);
  }, [enterThinking, send, sendSetState, generateAudio, generatedText]);

  const handlePlayOnStage = useCallback(() => {
    if (!generatedAudio) return;
    sendPlayGeneratedAudio(generatedAudio);
    setHasPlayedOnStage(true);
  }, [generatedAudio, sendPlayGeneratedAudio]);

  const handleNewQuestion = useCallback(() => {
    sendStop();
    setHasPlayedOnStage(false);
    resetLiveAi();
  }, [sendStop, resetLiveAi]);

  return (
    <div className="flex flex-col gap-3">
      <textarea
        value={question}
        onChange={(e) => setLiveAi({ question: e.target.value })}
        placeholder="Type the audience's question…"
        disabled={isPending || isApproved || hasPlayedOnStage}
        rows={3}
        className="w-full resize-none rounded border border-white/10 bg-white/[0.02] p-2 text-sm placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-50"
      />

      {!hasAnswer && (
        <button
          type="button"
          onClick={handleAsk}
          disabled={!question.trim() || isPending}
          className="rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-30"
        >
          {isPending ? "Thinking…" : "Ask CORA"}
        </button>
      )}

      {error && (
        <p className="text-xs" style={{ color: "var(--color-error)" }}>
          {error}
        </p>
      )}

      {hasAnswer && (
        <div className="flex flex-col gap-2 rounded border border-white/10 bg-white/[0.02] p-3">
          <p className="text-sm">{generatedText}</p>

          {hasPlayedOnStage ? (
            <>
              <p
                className="font-mono text-[10px] tracking-widest uppercase"
                style={{ color: "var(--color-primary)" }}
              >
                {isSpeaking ? "♪ Speaking on stage…" : "✓ Played on stage"}
              </p>
              {!isSpeaking && (
                <button
                  type="button"
                  onClick={handlePlayOnStage}
                  disabled={!displayConnected}
                  title={displayConnected ? "Play it again" : "Display not connected"}
                  className="rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  Replay
                </button>
              )}
              <button
                type="button"
                onClick={handleNewQuestion}
                className="rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60"
              >
                Ask Another Question
              </button>
            </>
          ) : isApproved ? (
            <>
              <p
                className="font-mono text-[10px] tracking-widest uppercase"
                style={{ color: "var(--color-primary)" }}
              >
                {ttsStatus === "success"
                  ? "✓ Audio ready"
                  : ttsStatus === "error"
                    ? "✗ Audio generation failed"
                    : "Generating audio…"}
              </p>
              {ttsStatus === "success" && (
                <button
                  type="button"
                  onClick={handlePlayOnStage}
                  disabled={!displayConnected}
                  title={displayConnected ? undefined : "Display not connected"}
                  className="rounded border border-primary/40 py-2 text-sm font-medium text-primary hover:border-primary/70 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  Play on Stage
                </button>
              )}
              {ttsStatus === "error" && (
                <button
                  type="button"
                  onClick={() => void generateAudio(generatedText)}
                  className="rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60"
                >
                  Retry Audio Generation
                </button>
              )}
              <button
                type="button"
                onClick={handleNewQuestion}
                className="rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60"
              >
                Ask Another Question
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleApprove}
                className="flex-1 rounded border border-white/10 py-2 text-xs font-medium uppercase tracking-wide hover:border-primary/60"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={isPending}
                className="flex-1 rounded border border-white/10 py-2 text-xs font-medium uppercase tracking-wide hover:border-white/30 disabled:opacity-30"
              >
                Regenerate
              </button>
              <button
                type="button"
                onClick={handleReject}
                className="flex-1 rounded border border-white/10 py-2 text-xs font-medium uppercase tracking-wide hover:border-error/60"
              >
                Reject
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
