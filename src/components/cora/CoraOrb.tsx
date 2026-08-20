"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import type { CoraState } from "@/src/types";

interface CoraOrbProps {
  coraState: CoraState;
  /** Polled via rAF, not React state, while SPEAKING — keeps 60fps audio reactivity off the render path. */
  getAudioLevel?: () => number;
  /** "lg" (default) for the cinematic display; "sm" for compact contexts like the operator preview panel. */
  size?: "lg" | "sm";
}

const CONTAINER_SIZE = {
  lg: "h-64 w-64 sm:h-80 sm:w-80",
  sm: "h-32 w-32",
};

const CORE_SIZE = {
  lg: "h-32 w-32 sm:h-40 sm:w-40",
  sm: "h-16 w-16",
};

const CORE_SCALE: Record<CoraState, number> = {
  IDLE: 1,
  LISTENING: 1.14,
  THINKING: 1.08,
  GENERATING: 1.18,
  SPEAKING: 1.16,
  ERROR: 0.92,
};

const CORE_GLOW: Record<CoraState, number> = {
  IDLE: 0.55,
  LISTENING: 0.75,
  THINKING: 0.65,
  GENERATING: 0.85,
  SPEAKING: 0.9,
  ERROR: 0.25,
};

const RING_SPIN_SECONDS: Record<CoraState, number | null> = {
  IDLE: null,
  LISTENING: null,
  THINKING: 6,
  GENERATING: 3,
  SPEAKING: 6,
  ERROR: null,
};

/**
 * CORA's central visual focal point — a glowing core whose motion communicates
 * state (design.md §52-53). Continuous idle "breathing" is a CSS animation;
 * cross-state transitions (scale/glow) are driven by `motion` so they read as
 * one coherent, spring-eased identity rather than a jump-cut.
 */
export function CoraOrb({ coraState, getAudioLevel, size = "lg" }: CoraOrbProps) {
  const isError = coraState === "ERROR";
  const ringSpinSeconds = RING_SPIN_SECONDS[coraState];
  const haloRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (coraState !== "SPEAKING" || !getAudioLevel) {
      if (haloRef.current) {
        haloRef.current.style.opacity = "0";
        haloRef.current.style.transform = "scale(1)";
      }
      return;
    }

    let rafId: number;
    const tick = () => {
      const level = getAudioLevel();
      if (haloRef.current) {
        haloRef.current.style.opacity = String(0.25 + level * 0.6);
        haloRef.current.style.transform = `scale(${1 + level * 0.45})`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [coraState, getAudioLevel]);

  return (
    <div className={`relative flex items-center justify-center ${CONTAINER_SIZE[size]}`}>
      <div
        ref={haloRef}
        className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-[opacity,transform] duration-150 ease-out"
        style={{
          background:
            "radial-gradient(circle, rgba(var(--color-secondary-rgb), 0.5), transparent 70%)",
        }}
      />
      {!isError && (
        <div
          className="absolute inset-0 rounded-full"
          style={{
            animation: "cora-pulse-ring 3.2s ease-out infinite",
            border: "1px solid rgba(var(--color-primary-rgb), 0.35)",
          }}
        />
      )}

      {ringSpinSeconds && (
        <div
          className="absolute inset-6 rounded-full"
          style={{
            border: "1px solid rgba(var(--color-secondary-rgb), 0.4)",
            borderTopColor: "transparent",
            borderBottomColor: "transparent",
            animation: `cora-spin-slow ${ringSpinSeconds}s linear infinite`,
          }}
        />
      )}
      {ringSpinSeconds && (
        <div
          className="absolute inset-10 rounded-full"
          style={{
            border: "1px solid rgba(var(--color-primary-rgb), 0.3)",
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
            animation: `cora-spin-slow-reverse ${ringSpinSeconds * 1.6}s linear infinite`,
          }}
        />
      )}

      <motion.div
        className={`relative rounded-full transition-shadow duration-700 ease-out ${CORE_SIZE[size]}`}
        style={{
          background: isError
            ? "radial-gradient(circle at 35% 30%, rgba(var(--color-error-rgb),0.9), rgba(var(--color-error-rgb),0.15) 70%)"
            : "radial-gradient(circle at 35% 30%, var(--color-primary), var(--color-highlight) 55%, transparent 75%)",
          animation: isError ? undefined : "cora-breathe 4.5s ease-in-out infinite",
          boxShadow: `0 0 ${60 * CORE_GLOW[coraState]}px ${18 * CORE_GLOW[coraState]}px rgba(${
            isError ? "var(--color-error-rgb)" : "var(--color-primary-rgb)"
          }, ${CORE_GLOW[coraState]})`,
        }}
        animate={{ scale: CORE_SCALE[coraState] }}
        transition={{ type: "spring", stiffness: 90, damping: 16 }}
      />
    </div>
  );
}
