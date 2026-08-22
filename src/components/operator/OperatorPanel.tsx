"use client";

import { useCallback, useEffect, useState } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import { useOperatorBroadcast } from "@/src/cora/useOperatorBroadcast";
import { useLibraryHydration } from "@/src/cora/useLibraryHydration";
import { getResponseById, getAllResponses, getAllConversations, refetchLibrary } from "@/src/cora/ResponseRouter";
import { DEFAULT_SHORTCUTS, needsConfirmation } from "@/src/cora/CoraConfig";
import type { CoraResponse, Conversation } from "@/src/types";
import { OperatorStatusBar } from "@/src/components/operator/OperatorStatusBar";
import { QuickResponses } from "@/src/components/operator/QuickResponses";
import { ConversationBrowser } from "@/src/components/operator/ConversationBrowser";
import { CreateConversationDialog } from "@/src/components/operator/CreateConversationDialog";
import { PlaybackControls } from "@/src/components/operator/PlaybackControls";
import { ConfirmDialog } from "@/src/components/operator/ConfirmDialog";
import { CoraOrb } from "@/src/components/cora/CoraOrb";
import { CoraWaveform } from "@/src/components/cora/CoraWaveform";
import { CoraStateIndicator } from "@/src/components/cora/CoraStateIndicator";

// The operator tab has no audio of its own to analyse — the display tab is
// the sole audio owner (see CoraController). The preview panel below mirrors
// CORA's state, not a live audio signal.
const noFrequencyData = () => null;

/**
 * Professional broadcast-control-panel UI (design.md §58) — dense, high
 * click-target, distinct from the sparse cinematic /display route.
 *
 * Sends commands over BroadcastChannel and mirrors the display tab's
 * STATE_SYNC/ERROR broadcasts into the local store (useOperatorBroadcast) —
 * it never plays audio itself, matching the display-is-authoritative
 * architecture.
 */
export function OperatorPanel() {
  const coraState = useCoraStore((s) => s.coraState);
  const playback = useCoraStore((s) => s.playback);
  const currentResponse = useCoraStore((s) => s.currentResponse);
  const displayConnected = useCoraStore((s) => s.operator.displayConnected);
  const responses = useCoraStore((s) => s.library.responses);
  const conversations = useCoraStore((s) => s.library.conversations);
  const patchLibraryResponse = useCoraStore((s) => s.patchLibraryResponse);
  const setLibrary = useCoraStore((s) => s.setLibrary);
  const quickResponses = responses.filter((r) => r.isQuickResponse);

  useLibraryHydration();
  const { sendPlayResponse, sendPause, sendResume, sendStop, sendListen } = useOperatorBroadcast();
  const [confirmTarget, setConfirmTarget] = useState<CoraResponse | null>(null);
  const [conversationDialog, setConversationDialog] = useState<
    { existingConversation?: Conversation; existingPartsCount?: number } | null
  >(null);

  const handleLibrarySaved = useCallback(async () => {
    try {
      await refetchLibrary();
      setLibrary(getAllResponses() as CoraResponse[], getAllConversations());
    } catch (err) {
      console.error("Failed to refresh library after save:", err);
    }
  }, [setLibrary]);

  const handleAddParts = useCallback(
    (conversation: Conversation) => {
      const existingPartsCount = responses.filter((r) => r.conversationId === conversation.id).length;
      setConversationDialog({ existingConversation: conversation, existingPartsCount });
    },
    [responses]
  );

  const handleToggleQuickResponse = useCallback(
    async (response: CoraResponse) => {
      const next = !response.isQuickResponse;
      patchLibraryResponse(response.id, { isQuickResponse: next }); // optimistic
      try {
        const res = await fetch(`/api/responses/${response.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isQuickResponse: next }),
        });
        if (!res.ok) throw new Error(`PATCH /api/responses/${response.id} failed: ${res.status}`);
      } catch (err) {
        console.error("Failed to toggle quick response, reverting:", err);
        patchLibraryResponse(response.id, { isQuickResponse: !next });
      }
    },
    [patchLibraryResponse]
  );

  const play = useCallback(
    (response: CoraResponse) => {
      sendPlayResponse(response.id);
    },
    [sendPlayResponse]
  );

  const handleSelect = useCallback(
    (response: CoraResponse) => {
      if (!displayConnected) return; // nothing is listening — see the banner below
      if (needsConfirmation(response.id)) {
        setConfirmTarget(response);
      } else {
        play(response);
      }
    },
    [displayConnected, play]
  );

  const handlePlayPause = useCallback(() => {
    if (!displayConnected) return;
    if (playback.status === "playing") sendPause();
    else if (playback.status === "paused") sendResume();
  }, [displayConnected, playback.status, sendPause, sendResume]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (confirmTarget) return; // let the dialog own Escape/Enter while open
      if (!displayConnected) return; // shortcuts would silently no-op otherwise

      const key = event.key.toLowerCase();
      const shortcut = DEFAULT_SHORTCUTS.find((s) => s.key.toLowerCase() === key);
      if (!shortcut) return;

      event.preventDefault();
      switch (shortcut.action.kind) {
        case "playResponse": {
          const response = getResponseById(shortcut.action.responseId);
          if (response) handleSelect(response);
          break;
        }
        case "playPause":
          handlePlayPause();
          break;
        case "stop":
          sendStop();
          break;
        case "liveAi":
          // No-op until Task 2.1's Live AI panel exists.
          break;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmTarget, displayConnected, handleSelect, handlePlayPause, sendStop]);

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-text">
      <OperatorStatusBar
        coraState={coraState}
        displayConnected={displayConnected}
        onListen={sendListen}
        onStop={sendStop}
      />

      {!displayConnected && (
        <div
          className="flex items-center gap-2 border-b px-4 py-2 font-mono text-xs tracking-widest uppercase"
          style={{ borderColor: "rgba(var(--color-error-rgb), 0.3)", background: "rgba(var(--color-error-rgb), 0.08)", color: "var(--color-error)" }}
        >
          <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "var(--color-error)" }} />
          Display not connected — open /display to enable playback
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6 overflow-y-auto pr-2">
          <section>
            <h2 className="mb-2 font-mono text-[10px] tracking-widest text-muted uppercase">Quick Responses</h2>
            <QuickResponses
              responses={quickResponses}
              activeResponseId={currentResponse?.id}
              onSelect={handleSelect}
              disabled={!displayConnected}
            />
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-mono text-[10px] tracking-widest text-muted uppercase">Conversations &amp; Responses</h2>
              <button
                type="button"
                onClick={() => setConversationDialog({})}
                className="rounded border border-white/10 px-2 py-1 font-mono text-[9px] uppercase text-primary hover:border-white/20"
              >
                + New Conversation
              </button>
            </div>
            <ConversationBrowser
              responses={responses}
              conversations={conversations}
              activeResponseId={currentResponse?.id}
              onSelect={handleSelect}
              onToggleQuickResponse={handleToggleQuickResponse}
              onAddParts={handleAddParts}
              disabled={!displayConnected}
            />
          </section>

          <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4 opacity-50">
            <h2 className="mb-1 font-mono text-[10px] tracking-widest text-muted uppercase">Live AI</h2>
            <p className="text-xs text-muted">Available in Phase 2.</p>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <CoraOrb coraState={coraState} size="sm" />
            <CoraWaveform coraState={coraState} getFrequencyData={noFrequencyData} width={260} height={48} />
            <CoraStateIndicator coraState={coraState} />
          </div>

          <PlaybackControls
            currentResponse={currentResponse}
            playback={playback}
            onPlayPause={handlePlayPause}
            onStop={sendStop}
            disabled={!displayConnected}
          />
        </div>
      </div>

      {confirmTarget && (
        <ConfirmDialog
          title={`Play "${confirmTarget.title}"?`}
          message="This response requires confirmation before playing."
          onConfirm={() => {
            play(confirmTarget);
            setConfirmTarget(null);
          }}
          onCancel={() => setConfirmTarget(null)}
        />
      )}

      {conversationDialog && (
        <CreateConversationDialog
          existingConversation={conversationDialog.existingConversation}
          existingPartsCount={conversationDialog.existingPartsCount}
          onClose={() => setConversationDialog(null)}
          onSaved={handleLibrarySaved}
        />
      )}
    </div>
  );
}
