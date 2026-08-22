"use client";

import { useCallback } from "react";
import { useCoraStore } from "@/src/store/coraStore";

/**
 * Operator-typed Q&A against the CORA live agent (design.md Live AI panel).
 * Text-only for now — the answer is reviewed here before it's ever spoken;
 * "Approve" marks it reviewed but doesn't play anything yet, since TTS
 * (ElevenLabs) is a later phase. Ask/Regenerate hit /api/live-ai/ask, which
 * runs the same persistent event-long thread every time.
 *
 * Drives CORA's shared state machine directly (not broadcast to /display,
 * so the audience never sees CORA "think" about an answer that might get
 * rejected): asking holds THINKING for as long as the answer sits
 * unapproved — even after the LLM request itself resolves — Approve moves
 * to GENERATING (where TTS generation will plug in), and the existing
 * Stop/Listen operator controls double as an "abandon this review" escape
 * hatch back to IDLE/LISTENING, which the UI below reacts to automatically
 * since "approved" is derived from coraState rather than tracked separately.
 */
export function LiveAiPanel() {
  const question = useCoraStore((s) => s.liveAi.question);
  const generatedText = useCoraStore((s) => s.liveAi.generatedText);
  const generationStatus = useCoraStore((s) => s.liveAi.generationStatus);
  const error = useCoraStore((s) => s.liveAi.error);
  const setLiveAi = useCoraStore((s) => s.setLiveAi);
  const resetLiveAi = useCoraStore((s) => s.resetLiveAi);
  const coraState = useCoraStore((s) => s.coraState);
  const send = useCoraStore((s) => s.send);
  const forceIdle = useCoraStore((s) => s.forceIdle);

  const enterThinking = useCallback(() => {
    if (useCoraStore.getState().coraState !== "THINKING") {
      forceIdle();
      send({ type: "THINK" });
    }
  }, [forceIdle, send]);

  const ask = useCallback(
    async (q: string) => {
      enterThinking();
      setLiveAi({ generationStatus: "pending", error: null, generatedText: "" });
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

  const isPending = generationStatus === "pending";
  const hasAnswer = generationStatus === "success" && generatedText.length > 0;
  // Approval is a state-machine transition, not separately tracked — pressing
  // the operator's existing Stop/Listen controls while reviewing falls back
  // out of "approved" automatically, since those force coraState elsewhere.
  const isApproved = coraState === "GENERATING" || coraState === "SPEAKING";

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
    forceIdle();
    setLiveAi({ generatedText: "", generationStatus: "idle", error: null });
  }, [forceIdle, setLiveAi]);

  const handleApprove = useCallback(() => {
    enterThinking(); // no-op if already THINKING; recovers if Stop/Listen moved us elsewhere
    send({ type: "GENERATE" });
  }, [enterThinking, send]);

  const handleNewQuestion = useCallback(() => {
    forceIdle();
    resetLiveAi();
  }, [forceIdle, resetLiveAi]);

  return (
    <div className="flex flex-col gap-3">
      <textarea
        value={question}
        onChange={(e) => setLiveAi({ question: e.target.value })}
        placeholder="Type the audience's question…"
        disabled={isPending || isApproved}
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

          {isApproved ? (
            <>
              <p
                className="font-mono text-[10px] tracking-widest uppercase"
                style={{ color: "var(--color-primary)" }}
              >
                ✓ Approved — text-to-speech arrives in a later phase
              </p>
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
