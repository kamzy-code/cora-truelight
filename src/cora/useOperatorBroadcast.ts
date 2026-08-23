"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import { createCoraChannel, type BroadcastMessage } from "@/src/cora/broadcastChannel";
import type { CoraState, GeneratedAudio } from "@/src/types";

const HEARTBEAT_INTERVAL_MS = 2000;
const CONNECTION_TIMEOUT_MS = 5000;

/**
 * Operator-side BroadcastChannel glue: sends playback commands to the
 * display tab and mirrors its STATE_SYNC/ERROR broadcasts into the local
 * store. The operator never touches audio directly (see CoraController,
 * which is display-only and authoritative).
 */
export function useOperatorBroadcast() {
  const [channel] = useState(() => createCoraChannel());
  const applyRemoteState = useCoraStore((s) => s.applyRemoteState);
  const setPlayback = useCoraStore((s) => s.setPlayback);
  const setCurrentResponse = useCoraStore((s) => s.setCurrentResponse);
  const setError = useCoraStore((s) => s.setError);
  const setOperator = useCoraStore((s) => s.setOperator);
  const send = useCoraStore((s) => s.send);
  const forceIdle = useCoraStore((s) => s.forceIdle);
  const lastSeenRef = useRef(0);

  useEffect(() => {
    if (!channel) return;

    function markAlive() {
      lastSeenRef.current = Date.now();
      setOperator({ displayConnected: true });
    }

    function onMessage(event: MessageEvent<BroadcastMessage>) {
      const message = event.data;
      if (message.source !== "display") return;
      markAlive();

      switch (message.type) {
        case "STATE_SYNC":
          applyRemoteState(message.payload.coraState);
          setPlayback(message.payload.playback);
          setCurrentResponse(message.payload.currentResponse);
          break;
        case "ERROR":
          setError({ message: message.message, recoverable: message.recoverable, source: "system" });
          break;
        case "PONG":
          break; // markAlive() above already covers it
      }
    }

    channel.addEventListener("message", onMessage);

    const heartbeat = setInterval(() => {
      channel.postMessage({ type: "PING", source: "operator" } satisfies BroadcastMessage);
      if (Date.now() - lastSeenRef.current > CONNECTION_TIMEOUT_MS) {
        setOperator({ displayConnected: false });
      }
    }, HEARTBEAT_INTERVAL_MS);

    channel.postMessage({ type: "PING", source: "operator" } satisfies BroadcastMessage);

    // Deliberately never channel.close() here: `channel` is a long-lived
    // singleton (useState) that must survive React's dev-mode effect
    // double-invocation (mount -> cleanup -> mount). Closing it would
    // permanently kill it while the same object keeps being reused on
    // remount — see the matching comment in CoraController.ts.
    return () => {
      channel.removeEventListener("message", onMessage);
      clearInterval(heartbeat);
    };
  }, [channel, applyRemoteState, setPlayback, setCurrentResponse, setError, setOperator]);

  const sendPlayResponse = useCallback(
    (responseId: string) => {
      channel?.postMessage({ type: "PLAY_RESPONSE", responseId, source: "operator" } satisfies BroadcastMessage);
    },
    [channel]
  );

  const sendPause = useCallback(() => {
    channel?.postMessage({ type: "PAUSE", source: "operator" } satisfies BroadcastMessage);
  }, [channel]);

  const sendResume = useCallback(() => {
    channel?.postMessage({ type: "RESUME", source: "operator" } satisfies BroadcastMessage);
  }, [channel]);

  // Also drive the local state machine directly (not just the broadcast) —
  // these controls double as the escape hatch out of a Live AI review
  // (THINKING/GENERATING), so the operator's own preview updates instantly
  // rather than waiting on a connected display's STATE_SYNC to echo back.
  const sendStop = useCallback(() => {
    channel?.postMessage({ type: "STOP", source: "operator" } satisfies BroadcastMessage);
    forceIdle();
  }, [channel, forceIdle]);

  /** Forces CORA into an arbitrary state on both the display (unconditionally, via applyRemoteState) and locally — Live AI's THINKING/GENERATING review states use this to stay visible on stage, not just to the operator. */
  const sendSetState = useCallback(
    (state: CoraState) => {
      channel?.postMessage({ type: "SET_STATE", state, source: "operator" } satisfies BroadcastMessage);
    },
    [channel]
  );

  const sendListen = useCallback(() => {
    sendSetState("LISTENING");
    send({ type: "LISTEN" });
  }, [sendSetState, send]);

  /** Tells the display tab a conversation/response was created, edited, or deleted so it refetches instead of playing against a stale cache until its next manual reload. */
  const sendLibraryUpdated = useCallback(() => {
    channel?.postMessage({ type: "LIBRARY_UPDATED", source: "operator" } satisfies BroadcastMessage);
  }, [channel]);

  /** Plays an approved, already-generated Live AI answer on the display — the one moment Live AI touches the display at all. Display's own playAudioNow takes it from there (SPEAK -> ... -> RESOLVE), echoed back via STATE_SYNC like any other playback. */
  const sendPlayGeneratedAudio = useCallback(
    (audio: GeneratedAudio) => {
      channel?.postMessage({ type: "PLAY_GENERATED_AUDIO", audio, source: "operator" } satisfies BroadcastMessage);
    },
    [channel]
  );

  return {
    sendPlayResponse,
    sendPause,
    sendResume,
    sendStop,
    sendListen,
    sendSetState,
    sendLibraryUpdated,
    sendPlayGeneratedAudio,
  };
}
