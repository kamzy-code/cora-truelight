import type { ReactNode } from "react";

export type ChatVariant = "compact" | "roomy";

const SHAPE: Record<ChatVariant, string> = {
  compact: "max-w-[88%] rounded-lg px-3 py-2 text-sm",
  roomy: "max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed",
};

/** One message bubble — user right/tinted, CORA left/outlined. Children render inside (actions, badges). */
export function ChatBubble({
  role,
  variant = "compact",
  children,
}: {
  role: "user" | "assistant";
  variant?: ChatVariant;
  children: ReactNode;
}) {
  const isUser = role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={SHAPE[variant]}
        style={
          isUser
            ? { background: "rgba(var(--color-primary-rgb), 0.16)" }
            : { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }
        }
      >
        {children}
      </div>
    </div>
  );
}

/** Transient status line inside the thread ("Thinking…", "Listening…", "Transcribing…"). */
export function ChatStatusBubble({
  side,
  variant = "compact",
  children,
}: {
  side: "left" | "right";
  variant?: ChatVariant;
  children: ReactNode;
}) {
  return (
    <div className={`flex ${side === "right" ? "justify-end" : "justify-start"}`}>
      <div
        className={`${side === "right" ? "flex items-center gap-2 " : ""}${SHAPE[variant]} text-muted`}
        style={
          side === "right"
            ? { background: "rgba(var(--color-primary-rgb), 0.08)" }
            : { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }
        }
      >
        {children}
      </div>
    </div>
  );
}
