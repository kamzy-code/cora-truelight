"use client";

import { useCallback, useEffect, useRef } from "react";
import { coraConfig } from "@/src/config/cora";
import { ChatBubble, ChatStatusBubble } from "@/src/components/chat/ChatBubble";
import { ChatComposer } from "@/src/components/chat/ChatComposer";
import { MicLevelMeter } from "@/src/components/chat/MicLevelMeter";
import { SpeakerIcon } from "@/src/components/chat/icons";
import { FallbackPanel } from "@/src/components/public/FallbackPanel";
import { TurnstileGate } from "@/src/components/public/TurnstileGate";
import { RichText } from "@/src/components/public/RichText";
import { usePublicChat } from "@/src/components/public/usePublicChat";

const LINK_BUTTON =
  "font-mono text-[10px] uppercase tracking-wide text-muted hover:text-primary disabled:opacity-30";

/** The main, public face of CORA: a plain chat — type, or (when voice is available) tap the mic and talk. */
export function PublicChat() {
  const chat = usePublicChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { phase, config } = chat;
  const idle = phase === "idle";
  const offline = config.tier === "offline";
  const needsVerification = config.verification.required && !config.verification.verified;
  const inputLocked = !config.ready || offline || needsVerification;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [chat.messages, phase]);

  const { refreshConfig } = chat;
  const handleVerified = useCallback(
    async (token: string) => {
      try {
        const res = await fetch("/api/chat/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (res.ok) await refreshConfig();
      } catch {
        // The widget stays up; the visitor can retry.
      }
    },
    [refreshConfig]
  );

  const handleClear = useCallback(() => {
    if (window.confirm("Clear this conversation? This deletes it from our servers too.")) void chat.clearConversation();
  }, [chat]);

  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col px-4 pt-4 pb-3">
      <header className="flex shrink-0 items-center justify-between gap-3 pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{coraConfig.assistantName}</h1>
          <p className="text-xs text-muted">{coraConfig.tagline}</p>
        </div>
        <div className="flex items-center gap-2">
          {chat.messages.length > 0 && (
            <button type="button" onClick={handleClear} className={LINK_BUTTON}>
              Clear
            </button>
          )}
          {config.voiceEnabled && (
            <button
              type="button"
              onClick={chat.toggleVoiceReplies}
              aria-pressed={chat.voiceReplies}
              title={chat.voiceReplies ? "Voice replies on" : "Voice replies off"}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs"
              style={{
                borderColor: chat.voiceReplies ? "var(--color-primary)" : "rgba(255,255,255,0.1)",
                color: chat.voiceReplies ? "var(--color-primary)" : "var(--color-muted)",
              }}
            >
              <SpeakerIcon size={14} muted={!chat.voiceReplies} />
              Voice replies
            </button>
          )}
        </div>
      </header>

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1" aria-live="polite">
        <ChatBubble role="assistant" variant="roomy">
          <p className="whitespace-pre-wrap">{coraConfig.welcome}</p>
        </ChatBubble>

        {chat.messages.map((message) => (
          <ChatBubble key={message.id} role={message.role} variant="roomy">
            <p className="whitespace-pre-wrap">{message.role === "assistant" ? <RichText text={message.text} /> : message.text}</p>
            {message.role === "assistant" && message.answerToken && (
              <div className="mt-2 flex items-center gap-4">
                {config.voiceEnabled && (
                  <button
                    type="button"
                    onClick={() => void chat.listenTo(message)}
                    disabled={!idle}
                    className={`flex items-center gap-1.5 ${LINK_BUTTON}`}
                  >
                    <SpeakerIcon size={12} /> Listen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void chat.reportAnswer(message)}
                  disabled={chat.reportedIds.has(message.id)}
                  className={LINK_BUTTON}
                >
                  {chat.reportedIds.has(message.id) ? "Reported — thank you" : "Report a problem"}
                </button>
              </div>
            )}
          </ChatBubble>
        ))}

        {phase === "thinking" && (
          <ChatStatusBubble side="left" variant="roomy">
            Thinking…
          </ChatStatusBubble>
        )}
        {phase === "preparing" && (
          <ChatStatusBubble side="left" variant="roomy">
            Preparing voice…
          </ChatStatusBubble>
        )}
        {phase === "speaking" && (
          <ChatStatusBubble side="left" variant="roomy">
            🔊 Speaking…
          </ChatStatusBubble>
        )}
        {phase === "listening" && (
          <ChatStatusBubble side="right" variant="roomy">
            <span>🎙 Listening…</span>
            <MicLevelMeter analyser={chat.micAnalyser} />
          </ChatStatusBubble>
        )}
        {phase === "transcribing" && (
          <ChatStatusBubble side="right" variant="roomy">
            Transcribing…
          </ChatStatusBubble>
        )}

        {offline && <FallbackPanel contactEmail={config.contactEmail} />}
      </div>

      {chat.error && (
        <p className="shrink-0 pt-2 text-sm" role="alert" style={{ color: "var(--color-error)" }}>
          {chat.error}
        </p>
      )}

      <div className="shrink-0 pt-3">
        {needsVerification && config.verification.siteKey && (
          <div className="pb-3">
            <p className="pb-2 text-center text-xs text-muted">One quick check before we chat:</p>
            <TurnstileGate siteKey={config.verification.siteKey} onToken={handleVerified} />
          </div>
        )}
        <ChatComposer
          variant="roomy"
          value={chat.draft}
          onChange={chat.setDraft}
          onSend={chat.send}
          placeholder={`Message ${coraConfig.assistantName}…`}
          inputDisabled={!idle || inputLocked}
          sendDisabled={!chat.draft.trim() || !idle || inputLocked}
          mic={
            config.voiceEnabled
              ? {
                  onClick: () => void chat.toggleMic(),
                  busy: phase !== "idle",
                  disabled: inputLocked,
                  title:
                    phase === "listening"
                      ? "Tap to finish and send"
                      : phase === "idle"
                        ? "Tap to speak"
                        : "Stop",
                }
              : undefined
          }
        />
        <p className="pt-2 text-center text-[11px] text-muted">
          {coraConfig.disclaimer}{" "}
          <a href="/privacy" className="underline underline-offset-2 hover:text-primary">
            Privacy
          </a>
        </p>
      </div>
    </main>
  );
}
