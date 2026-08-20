"use client";

import { useEffect, useRef } from "react";
import type { CoraState } from "@/src/types";

interface CoraWaveformProps {
  coraState: CoraState;
  getFrequencyData: () => Uint8Array | null;
  width?: number;
  height?: number;
}

const BAR_COUNT = 40;

/**
 * Canvas-based bar visualizer. Runs its own requestAnimationFrame loop and
 * draws imperatively — no React state per frame, per §34's 60fps /
 * no-unnecessary-re-render requirement. Real frequency data drives the bars
 * while SPEAKING; a slow synthetic idle animation plays otherwise so the
 * waveform never sits dead (design.md §53 "stable waveform" at IDLE).
 */
export function CoraWaveform({ coraState, getFrequencyData, width = 320, height = 64 }: CoraWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let rafId: number;
    let idlePhase = 0;

    const width = canvas.width;
    const height = canvas.height;
    const barWidth = width / BAR_COUNT;

    const primary = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
    const secondary = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-secondary")
      .trim();

    function draw() {
      ctx!.clearRect(0, 0, width, height);
      const speaking = coraState === "SPEAKING";
      const freq = speaking ? getFrequencyData() : null;

      for (let i = 0; i < BAR_COUNT; i++) {
        let magnitude: number;
        if (freq) {
          const bin = freq[Math.floor((i / BAR_COUNT) * freq.length)];
          magnitude = bin / 255;
        } else {
          magnitude = 0.08 + 0.04 * Math.sin(idlePhase + i * 0.4);
        }

        const barHeight = Math.max(2, magnitude * height);
        const x = i * barWidth;
        const y = (height - barHeight) / 2;

        ctx!.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx!.globalAlpha = speaking ? 0.9 : 0.35;
        ctx!.fillRect(x, y, barWidth * 0.6, barHeight);
      }

      idlePhase += 0.04;
      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [coraState, getFrequencyData]);

  return <canvas ref={canvasRef} width={width} height={height} className="opacity-90" />;
}
