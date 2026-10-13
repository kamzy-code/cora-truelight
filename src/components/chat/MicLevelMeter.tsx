"use client";

import { useEffect, useRef } from "react";

/**
 * Live input-level bar sourced from the same MediaStream MediaRecorder is
 * capturing — canvas + requestAnimationFrame, same pattern as CoraWaveform,
 * but a separate minimal implementation rather than reusing that component
 * directly, since CoraWaveform is hard-wired to coraState === "SPEAKING"
 * (audience-facing playback) and this is a distinct concern (confirming the
 * input is actually picking up sound).
 */
export function MicLevelMeter({ analyser }: { analyser: AnalyserNode | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !analyser) return;

    const primary = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
    const data = new Uint8Array(analyser.frequencyBinCount);
    const width = canvas.width;
    const height = canvas.height;
    let rafId: number;

    function draw() {
      analyser!.getByteTimeDomainData(data);
      let sumSquares = 0;
      for (let i = 0; i < data.length; i++) {
        const normalized = (data[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const level = Math.min(1, Math.sqrt(sumSquares / data.length) * 4); // amplified for visibility

      ctx!.clearRect(0, 0, width, height);
      ctx!.fillStyle = "rgba(255,255,255,0.08)";
      ctx!.fillRect(0, 0, width, height);
      ctx!.fillStyle = primary;
      ctx!.fillRect(0, 0, width * level, height);

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analyser]);

  return <canvas ref={canvasRef} width={140} height={6} className="rounded-full" />;
}
