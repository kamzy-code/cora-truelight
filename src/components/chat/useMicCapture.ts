"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseMicCaptureOptions {
  /** localStorage key remembering the chosen input device across reloads. */
  storageKey: string;
  /** Receives the finished clip after stop() — transcription etc. is the caller's job. */
  onClip: (blob: Blob) => void;
  onError: (message: string) => void;
}

/**
 * Click-to-toggle microphone capture shared by the operator and public chat:
 * input-device list + persisted choice, getUserMedia/MediaRecorder, and a
 * live-level AnalyserNode. Owns every MediaStream/AudioContext it creates and
 * always tears them down (stop, unmount) so the browser's mic indicator never
 * lingers.
 */
export function useMicCapture({ storageKey, onClip, onError }: UseMicCaptureOptions) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Latest callbacks, read at call time, so recorder.onstop never closes over stale ones.
  const onClipRef = useRef(onClip);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onClipRef.current = onClip;
    onErrorRef.current = onError;
  });

  const refreshDevices = useCallback(async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === "audioinput"));
    } catch {
      // Enumeration failing just means the picker stays empty — not fatal.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of real external browser state on mount, not derived from props/state
    void refreshDevices();
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) setSelectedDeviceId(stored);
    } catch {
      // Storage unavailable (private browsing, etc.) — just falls back to the default microphone.
    }
  }, [refreshDevices, storageKey]);

  const selectDevice = useCallback(
    (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      try {
        localStorage.setItem(storageKey, deviceId);
      } catch {
        // Not persisted this session — the picker still works, just won't remember next time.
      }
    },
    [storageKey]
  );

  const teardown = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setAnalyser(null);
  }, []);

  useEffect(() => teardown, [teardown]);

  /** Resolves true once recording has actually started. */
  const start = useCallback(async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
      });
      streamRef.current = stream;
      void refreshDevices(); // labels are only populated once permission is granted
      try {
        const audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const node = audioCtx.createAnalyser();
        node.fftSize = 256;
        source.connect(node);
        audioContextRef.current = audioCtx;
        setAnalyser(node);
      } catch {
        // Level meter is cosmetic only — recording still works without it.
      }
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      return true;
    } catch {
      teardown();
      onErrorRef.current("Couldn't access the microphone — check permissions and the selected input device.");
      return false;
    }
  }, [selectedDeviceId, refreshDevices, teardown]);

  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      teardown();
      onClipRef.current(blob);
    };
    recorder.stop();
    setIsRecording(false);
  }, [teardown]);

  return { devices, selectedDeviceId, selectDevice, isRecording, analyser, start, stop };
}
