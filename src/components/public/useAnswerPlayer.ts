"use client";

import { useCallback, useEffect, useRef } from "react";

// Zero-length WAV: played once inside a user gesture to unlock programmatic playback (Safari/iOS only allow
// play() that was started from a gesture; CORA's reply audio arrives seconds later, long after the click).
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

interface PlayHandlers {
  onEnded: () => void;
  onError: () => void;
}

/** Plays raw audio bytes through one reusable element, holding the audio only in memory (blob URL, always revoked). */
export function useAnswerPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const unlockedRef = useRef(false);

  const element = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) audioRef.current = new Audio();
    return audioRef.current;
  }, []);

  /** Pause first, then detach the source, then revoke — revoking a URL the element still references can raise a spurious media error. */
  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  /** Call from a click/tap handler so later, asynchronous playback is permitted on iOS. */
  const unlock = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    const audio = element();
    audio.src = SILENT_WAV;
    audio.play().catch(() => {
      unlockedRef.current = false; // try again on the next gesture
    });
  }, [element]);

  const play = useCallback(
    async (bytes: ArrayBuffer, handlers: PlayHandlers) => {
      stop();
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      blobUrlRef.current = url;
      const audio = element();
      audio.onended = () => {
        stop();
        handlers.onEnded();
      };
      audio.onerror = () => {
        stop();
        handlers.onError();
      };
      audio.src = url;
      await audio.play();
    },
    [element, stop]
  );

  useEffect(() => stop, [stop]);

  return { unlock, play, stop };
}
