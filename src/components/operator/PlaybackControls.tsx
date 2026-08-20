"use client";

import type { CoraResponse, PlaybackState } from "@/src/types";

interface PlaybackControlsProps {
  currentResponse: CoraResponse | null;
  playback: PlaybackState;
  onPlayPause: () => void;
  onStop: () => void;
  disabled?: boolean;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function PlaybackControls({ currentResponse, playback, onPlayPause, onStop, disabled }: PlaybackControlsProps) {
  const canToggle = (playback.status === "playing" || playback.status === "paused") && !disabled;
  const progress = playback.duration > 0 ? Math.min(1, playback.currentTime / playback.duration) : 0;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4">
      <div className="min-h-10">
        <p className="text-sm font-medium">{currentResponse?.title ?? "No response selected"}</p>
        <p className="font-mono text-[10px] tracking-widest text-muted uppercase">{playback.status}</p>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${progress * 100}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-[10px] text-muted">
        <span>{formatTime(playback.currentTime)}</span>
        <span>{formatTime(playback.duration)}</span>
      </div>

      <div className="flex gap-2">
        <button
          onClick={onPlayPause}
          disabled={!canToggle}
          className="flex-1 rounded border border-white/10 py-2 text-sm font-medium hover:border-primary/60 disabled:opacity-30"
        >
          {playback.status === "playing" ? "Pause" : "Play"}
        </button>
        <button
          onClick={onStop}
          disabled={playback.status === "idle" || disabled}
          className="flex-1 rounded border border-white/10 py-2 text-sm font-medium hover:border-error/60 disabled:opacity-30"
        >
          Stop
        </button>
      </div>
    </div>
  );
}
