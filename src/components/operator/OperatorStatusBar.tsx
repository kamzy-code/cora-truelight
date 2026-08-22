import type { CoraState } from "@/src/types";
import type { LibraryStatus } from "@/src/store/coraStore";

const STATE_LABEL: Record<CoraState, string> = {
  IDLE: "ONLINE",
  LISTENING: "LISTENING",
  THINKING: "THINKING",
  GENERATING: "PREPARING RESPONSE",
  SPEAKING: "SPEAKING",
  ERROR: "TEMPORARILY UNAVAILABLE",
};

const LIBRARY_STATUS_LABEL: Record<LibraryStatus, string> = {
  idle: "LIBRARY SYNCING",
  loading: "LIBRARY SYNCING",
  ready: "LIBRARY SYNCED",
  error: "LIBRARY SYNC ERROR",
};

interface OperatorStatusBarProps {
  coraState: CoraState;
  displayConnected: boolean;
  libraryStatus: LibraryStatus;
  onListen: () => void;
  onStop: () => void;
}

function MicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="5" width="14" height="14" rx="1.5" />
    </svg>
  );
}

/**
 * Manual mic control (plan.md's operator-driven alternative to a click
 * triggering its own brief automatic warm-up): pressing it puts CORA into
 * LISTENING and holds it there — for demonstrating the state on stage, or
 * pacing a longer THINKING beat once a response is then chosen — until the
 * operator either plays something or hits stop.
 */
export function OperatorStatusBar({ coraState, displayConnected, libraryStatus, onListen, onStop }: OperatorStatusBarProps) {
  const isError = coraState === "ERROR";
  const isIdle = coraState === "IDLE";
  const libraryColor =
    libraryStatus === "error" ? "var(--color-error)" : libraryStatus === "ready" ? "var(--color-secondary)" : "var(--color-muted)";

  return (
    <header className="flex items-center justify-between border-b border-white/8 px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="text-lg font-semibold tracking-tight">CORA CONTROL</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onListen}
            disabled={!isIdle || !displayConnected}
            title={displayConnected ? "Start listening" : "Display not connected"}
            className="flex h-7 w-7 items-center justify-center rounded-full border transition-colors disabled:opacity-30"
            style={{
              borderColor: coraState === "LISTENING" ? "var(--color-primary)" : "rgba(255,255,255,0.15)",
              color: coraState === "LISTENING" ? "var(--color-primary)" : "var(--color-text)",
            }}
          >
            <MicIcon />
          </button>
          <button
            onClick={onStop}
            disabled={isIdle || !displayConnected}
            title={displayConnected ? "Stop" : "Display not connected"}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-text transition-colors hover:border-error/60 hover:text-error disabled:opacity-30"
          >
            <StopIcon />
          </button>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs tracking-widest uppercase">
          <span className="flex items-center gap-1.5" style={{ color: libraryColor }}>
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                background: libraryColor,
                boxShadow: libraryStatus === "error" ? `0 0 6px ${libraryColor}` : "none",
              }}
            />
            {LIBRARY_STATUS_LABEL[libraryStatus]}
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                background: displayConnected ? "var(--color-secondary)" : "var(--color-muted)",
                boxShadow: displayConnected ? "0 0 6px var(--color-secondary)" : "none",
              }}
            />
            {displayConnected ? "DISPLAY CONNECTED" : "DISPLAY OFFLINE"}
          </span>
          <span
            className="flex items-center gap-1.5"
            style={{ color: isError ? "var(--color-error)" : "var(--color-secondary)" }}
          >
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                background: isError ? "var(--color-error)" : "var(--color-secondary)",
                boxShadow: `0 0 6px ${isError ? "var(--color-error)" : "var(--color-secondary)"}`,
              }}
            />
            {STATE_LABEL[coraState]}
          </span>
        </div>
      </div>
    </header>
  );
}
