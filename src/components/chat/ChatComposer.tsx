"use client";

import type { KeyboardEvent } from "react";
import { MicIcon, SendIcon, StopSquareIcon } from "@/src/components/chat/icons";
import type { ChatVariant } from "@/src/components/chat/ChatBubble";

export interface ChatComposerMic {
  onClick: () => void;
  /** True while anything is in flight — the button then shows (and acts as) the kill switch. */
  busy: boolean;
  disabled?: boolean;
  title: string;
}

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  placeholder: string;
  inputDisabled?: boolean;
  sendDisabled?: boolean;
  /** When provided, a mic button renders beside the input and morphs into the kill switch while busy. */
  mic?: ChatComposerMic;
  variant?: ChatVariant;
}

/** Text box + (optional) mic/kill button + send icon — the input row shared by operator and public chat. */
export function ChatComposer({
  value,
  onChange,
  onSend,
  placeholder,
  inputDisabled,
  sendDisabled,
  mic,
  variant = "compact",
}: ChatComposerProps) {
  const roomy = variant === "roomy";

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  }

  const buttonShape = roomy ? "h-11 w-11 rounded-full" : "rounded px-3";

  return (
    <div className={`flex shrink-0 ${roomy ? "items-end gap-2" : "gap-2"}`}>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={inputDisabled}
        rows={1}
        maxLength={roomy ? 500 : undefined}
        className={`w-full resize-none border border-white/10 bg-white/[0.02] placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-50 ${
          roomy ? "max-h-32 min-h-11 rounded-2xl px-4 py-2.5 text-[15px]" : "rounded p-2 text-sm"
        }`}
      />
      {mic && (
        <button
          type="button"
          onClick={mic.onClick}
          disabled={mic.disabled}
          title={mic.title}
          aria-label={mic.title}
          className={`flex shrink-0 items-center justify-center border disabled:cursor-not-allowed disabled:opacity-30 ${buttonShape}`}
          style={{
            borderColor: mic.busy ? "var(--color-error)" : "rgba(255,255,255,0.1)",
            color: mic.busy ? "var(--color-error)" : "var(--color-text)",
          }}
        >
          {mic.busy ? <StopSquareIcon /> : <MicIcon />}
        </button>
      )}
      <button
        type="button"
        onClick={onSend}
        disabled={sendDisabled}
        title="Send"
        aria-label="Send"
        className={`flex shrink-0 items-center justify-center border border-white/10 hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-30 ${buttonShape}`}
      >
        <SendIcon />
      </button>
    </div>
  );
}
