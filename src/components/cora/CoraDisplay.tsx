"use client";

import { useCallback } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import { useCoraController } from "@/src/cora/CoraController";
import { CoraBackground } from "@/src/components/cora/CoraBackground";
import { CoraOrb } from "@/src/components/cora/CoraOrb";
import { CoraStatus } from "@/src/components/cora/CoraStatus";
import { CoraStateIndicator } from "@/src/components/cora/CoraStateIndicator";
import { CoraWaveform } from "@/src/components/cora/CoraWaveform";

/**
 * The audience-facing visual experience. This is the only thing OBS captures —
 * no operator chrome, no debug output, ever.
 */
export function CoraDisplay() {
  const coraState = useCoraStore((s) => s.coraState);
  // playResponse/stopPlayback are driven by incoming BroadcastChannel
  // commands inside the hook itself (Task 1.6) — nothing here calls them
  // directly.
  const { audioManager, audioUnlocked, unlockAudio } = useCoraController();

  const getAudioLevel = useCallback(() => audioManager?.getAudioLevel() ?? 0, [audioManager]);
  const getFrequencyData = useCallback(() => audioManager?.getFrequencyData() ?? null, [audioManager]);

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-background">
      <CoraBackground />
      <div className="relative z-10 flex flex-col items-center gap-10">
        <CoraStatus />
        <CoraOrb coraState={coraState} getAudioLevel={getAudioLevel} />
        <CoraWaveform coraState={coraState} getFrequencyData={getFrequencyData} />
        <CoraStateIndicator coraState={coraState} />
      </div>
      {!audioUnlocked && (
        <button
          onClick={unlockAudio}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background/90 backdrop-blur-sm"
        >
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--color-primary)", boxShadow: "0 0 12px var(--color-primary)" }}
          />
          <span className="font-mono text-xs tracking-widest text-muted uppercase">
            Click to enable CORA audio
          </span>
        </button>
      )}
    </div>
  );
}
