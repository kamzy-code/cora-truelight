"use client";

import { useEffect, useRef } from "react";
import { coraConfig } from "@/src/config/cora";
import { ChatBubble, ChatStatusBubble } from "@/src/components/chat/ChatBubble";
import { ChatComposer } from "@/src/components/chat/ChatComposer";
import { MicLevelMeter } from "@/src/components/chat/MicLevelMeter";
import { SpeakerIcon } from "@/src/components/chat/icons";
import { usePublicChat } from "@/src/components/public/usePublicChat";

/** The main, public face of CORA: a plain chat — type, or (when voice is enabled) tap the mic and talk. */
export function PublicChat() {
  const chat = usePublicChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { phase } = chat;
  const idle = phase === "idle";

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [chat.messages, phase]);

  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col px-4 pt-4 pb-3">
      <header className="flex shrink-0 items-center justify-between gap-3 pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{coraConfig.assistantName}</h1>
          <p className="text-xs text-muted">{coraConfig.tagline}</p>
        </div>
        {chat.voiceEnabled && (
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
      </header>

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1" aria-live="polite">
        <ChatBubble role="assistant" variant="roomy">
          <p className="whitespace-pre-wrap">{coraConfig.welcome}</p>
        </ChatBubble>

        {chat.messages.map((message) => (
          <ChatBubble key={message.id} role={message.role} variant="roomy">
            <p className="whitespace-pre-wrap">{message.text}</p>
            {message.role === "assistant" && chat.voiceEnabled && message.speechToken && (
              <button
                type="button"
                onClick={() => void chat.listenTo(message)}
                disabled={!idle}
                className="mt-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wide text-muted hover:text-primary disabled:opacity-30"
              >
                <SpeakerIcon size={12} /> Listen
              </button>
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
      </div>

      {chat.error && (
        <p className="shrink-0 pt-2 text-sm" role="alert" style={{ color: "var(--color-error)" }}>
          {chat.error}
        </p>
      )}

      <div className="shrink-0 pt-3">
        <ChatComposer
          variant="roomy"
          value={chat.draft}
          onChange={chat.setDraft}
          onSend={chat.send}
          placeholder={`Message ${coraConfig.assistantName}…`}
          inputDisabled={!idle}
          sendDisabled={!chat.draft.trim() || !idle}
          mic={
            chat.voiceEnabled
              ? {
                  onClick: () => void chat.toggleMic(),
                  busy: phase !== "idle",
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
        <p className="pt-2 text-center text-[11px] text-muted">{coraConfig.disclaimer}</p>
      </div>
    </main>
  );
}
