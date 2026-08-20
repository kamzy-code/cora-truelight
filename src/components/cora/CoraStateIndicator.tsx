import type { CoraState } from "@/src/types";

const STATE_LABEL: Record<CoraState, string> = {
  IDLE: "ONLINE",
  LISTENING: "LISTENING",
  THINKING: "THINKING",
  GENERATING: "PREPARING RESPONSE",
  SPEAKING: "SPEAKING",
  ERROR: "TEMPORARILY UNAVAILABLE",
};

const STATE_SUBTEXT: Record<CoraState, string> = {
  IDLE: "Awaiting interaction...",
  LISTENING: "",
  THINKING: "Analyzing request...",
  GENERATING: "Generating voice...",
  SPEAKING: "",
  ERROR: "Response unavailable — please stand by.",
};

interface CoraStateIndicatorProps {
  coraState: CoraState;
}

export function CoraStateIndicator({ coraState }: CoraStateIndicatorProps) {
  const isError = coraState === "ERROR";
  const isSettled = coraState === "IDLE";

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div className="flex items-center gap-2 font-mono text-xs tracking-[0.3em] text-muted uppercase">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            background: isError ? "var(--color-error)" : "var(--color-secondary)",
            boxShadow: `0 0 6px ${isError ? "var(--color-error)" : "var(--color-secondary)"}`,
            animation: isSettled ? "cora-breathe 4.5s ease-in-out infinite" : undefined,
          }}
        />
        <span>{STATE_LABEL[coraState]}</span>
      </div>
      <p className="h-4 text-xs text-muted">{STATE_SUBTEXT[coraState]}</p>
    </div>
  );
}
