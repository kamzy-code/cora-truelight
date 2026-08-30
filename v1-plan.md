# CORA v1 — Master Build Plan

**Status as of this document:** Phases 1 & 2 complete and demoed live. Phase 3 (this
document's main focus) is planned, not yet started.

This is the living plan for CORA's full v1 arc — from the offline-first prerecorded
runtime through to a speech-to-speech conversational agent. [`plan.md`](plan.md) is the
original MVP spec (Phase 1) and [`design.md`](design.md) is the visual design system;
both are still accurate for what they cover and are referenced rather than repeated here.
This document exists because the project has grown past a single MVP spec into multiple
phases, several of which (RAG, a vector database, a Mastra agent) were explicitly listed
as "do not build yet" in `plan.md` §40 and were deliberately built anyway once the Live AI
phase started — that departure is intentional and is called out below, not hidden.

---

## 1. Where we are

### Phase 1 — Prerecorded MVP ✅ complete
Full spec: [`plan.md`](plan.md) §1–39, §44. Visual system: [`design.md`](design.md).

- `/operator` (control panel) and `/display` (cinematic audience-facing view), synced
  live over `BroadcastChannel` — no server, no WebSocket.
- CORA state machine (`IDLE / LISTENING / THINKING / GENERATING / SPEAKING / ERROR`),
  driven by real audio playback events, not fake timers.
- Local audio playback + Web Audio analysis driving a reactive waveform.
- A MongoDB-backed response/conversation library (a deliberate upgrade from `plan.md`'s
  static-JSON spec) with a local-file-snapshot fallback so the display stays read-only
  playable if Mongo goes down mid-event.
- Runs with **zero internet/AI dependency** — this remains the permanent backup path.

### Phase 2 — Live AI: typed Q&A + TTS ✅ complete
- **Agent**: `src/mastra/agent.ts` — a Mastra `Agent` (`coraLiveAgent`) on OpenRouter
  (model swappable via `LIVE_AI_MODEL` env var), one persistent thread
  (`LIVE_AI_THREAD = "live-event"`) for the whole show.
- **RAG**: `src/mastra/ingest.ts` chunks/embeds documents from `data/` (fastembed, local,
  zero-cost) into a LibSQL vector index (`mastra-vectors.db`); `search_knowledge_base`
  (`@mastra/rag`'s `createVectorQueryTool`) lets the agent decide per-question whether to
  retrieve event-specific context or answer from general knowledge.
- **Memory**: `src/mastra/memory.ts` — a Mastra `Memory` + `LibSQLStore` (`mastra.db`)
  persists the full conversation for `LIVE_AI_THREAD`, independent of the vector store.
- **Frontend**: `LiveAiPanel.tsx` — operator types a question, reviews the LLM's draft,
  Approve/Regenerate/Reject, then Approve triggers ElevenLabs TTS
  (`/api/live-ai/speak`, custom cloned voice) and a distinct "Play on Stage" step
  broadcasts it to `/display`.
- **State machine integration**: THINKING/GENERATING now broadcast live to `/display`
  (not just the operator's own preview), and the existing Stop button doubles as the
  kill-switch — it already halts real audio and resets state in one action.

This is the point Phase 3 builds on. **Nothing in `src/mastra/**` needs to change** for
Phase 3 — same agent, same RAG tool, same persistent thread.

---

## 2. What "v1" means now

The original MVP framing (`plan.md` §39, §5.4 "Human approval for live AI") assumed Live
AI would always be a typed, operator-gated, occasional escape hatch. That's now `v1`'s
**fallback mode**, not its main mode. The new main mode:

> CORA is a speech-to-speech conversational agent — someone speaks a question into a
> stage mic, CORA hears it, thinks, and speaks the answer back in her own cloned voice,
> with no human approving each answer before it's heard, only an operator who can kill
> her mid-sentence if something goes wrong.

This does **not** touch the Phase 1 offline-first guarantee. Live AI (typed or spoken)
has always been online-only (`plan.md` §3.1 draws that line at the prerecorded path, not
at Live AI); Phase 3 just makes the online branch richer. If the network or any of the
three AI vendors (OpenRouter, ElevenLabs TTS, ElevenLabs STT) is down, the operator drops
back to the fully-local prerecorded library — that path is completely unaffected by
anything in this document.

---

## 3. Locked decisions (from brainstorming — treat as settled unless revisited)

| # | Decision | Chosen | Why |
|---|---|---|---|
| 1 | Who talks to CORA | Audience member on a stage mic, routed through the event mixer → a sound card → the operator's MacBook as its system audio input | Lets *any* mic at the event reach CORA without per-device app changes; capture is just "the selected system input device" |
| 2 | Moderation model | Operator kill-switch, **no** per-answer approval, in conversational mode | Approval gates aren't compatible with "conversation"; the existing Stop button already provides the safety net |
| 3 | Pipeline architecture | Cascaded (STT → agent → TTS), not a native realtime audio-to-audio model | Keeps the custom ElevenLabs voice natively; a realtime model would need a second voice-conversion hop to get the same result |
| 4 | Input capture | Push-to-talk, **click-to-toggle** (not press-and-hold) | Press-and-hold is bad UX on a mouse/trackpad; click to start listening, click again to stop and send |
| 5 | Barge-in / interruption | Not allowed — CORA must finish speaking before the mic can reopen | Simple, safe, avoids overlapping audio; can revisit later |
| 6 | STT provider | ElevenLabs Scribe | Same vendor as TTS — reuses the existing API key/SDK, one less account to manage |
| 7 | Coexistence with typed mode | One shared chat thread; a mode toggle changes only whether new turns need approval | Matches the fact the backend agent already has one continuous thread regardless of mode |
| 8 | Audio persistence | **None.** Audio is generated, streamed in-memory, played, and discarded. Only the response *text* is kept | Removes a growing pile of throwaway `.mp3` files; text is all that's meaningfully reusable |
| 9 | Chat history on refresh | Rebuilt by reading straight from Mastra's `liveAiMemory` (already persisted server-side) — no new persistence layer | The data already exists in `mastra.db`; a second store would just be another thing to keep in sync |
| 10 | Rejected/regenerated drafts in history | Left in, as Mastra's memory naturally has them | Simplest; Mastra can't tell "rejected" from "kept" without new bookkeeping, and this is a rare edge case |

---

## 4. Architecture

### 4.1 Typed mode (human-in-loop) — after the chat rework

```
operator types + sends
        │
        ▼
  new user message appended to chat log (client state)
        │
        ▼
  POST /api/live-ai/ask  →  coraLiveAgent.generate() (same thread/RAG as today)
        │
        ▼
  new CORA message appended, reviewStatus = "pending"
        │
   ┌────┴─────────────────┐
   │ Approve               │ Reject / Regenerate
   ▼                       ▼
POST /api/live-ai/speak   discard / re-ask
(ElevenLabs TTS, in-memory bytes — nothing written to disk)
   │
   ▼
"Play on Stage" (operator-gated, same as today)
   │
   ▼
PLAY_GENERATED_AUDIO broadcast — now carries the audio bytes themselves,
not a URL (see §4.3) → /display plays it → SPEAKING → ends → IDLE
```

### 4.2 Conversational mode (autonomous, kill-switch only)

```
operator clicks mic (toggle ON) — Listening
        │
   [audience member speaks into the mixer-fed mic input]
        │
operator clicks mic again (toggle OFF) — recording stops
        │
        ▼
  MediaRecorder blob → POST /api/live-ai/transcribe (ElevenLabs Scribe)
        │
        ▼
  transcribed text appended as a new user message (same chat thread as typed mode)
        │
        ▼
  POST /api/live-ai/ask  →  coraLiveAgent.generate()          ┐
        │                                                      │  all automatic,
        ▼                                                      │  no approval step
  POST /api/live-ai/speak (ElevenLabs TTS, in-memory)          │
        │                                                      │
        ▼                                                      │
  auto PLAY_GENERATED_AUDIO broadcast → /display → SPEAKING ───┘
        │
        ▼
  ends → IDLE → mic re-enabled for the next turn

At any point: operator clicks the mic button (now showing a kill-switch icon)
  → real STOP broadcast → display audio halted + state reset → ready to listen again
```

The mic button is a single control that changes meaning with state:
`IDLE` → mic icon, click starts listening. Any active state
(`LISTENING/THINKING/GENERATING/SPEAKING`) → kill-switch icon, click aborts everything
and returns to `IDLE`. This reuses the existing `forceIdle`/`sendStop` machinery — no new
state-machine transitions needed beyond what Phase 2 already added for THINKING/GENERATING.

### 4.3 In-memory audio transport (no disk persistence)

Today, `/api/live-ai/speak` writes an `.mp3` to `public/audio/generated/` and returns a
URL both tabs can independently fetch. That's being removed:

- `/api/live-ai/speak` returns the **raw audio bytes** directly
  (`Content-Type: audio/mpeg`), nothing written to disk.
- `GeneratedAudio` drops `url` in favor of carrying the bytes (`ArrayBuffer`) themselves.
- `PLAY_GENERATED_AUDIO` (`src/cora/broadcastChannel.ts`) posts that `ArrayBuffer`
  directly — `BroadcastChannel`'s structured-clone transfer handles this fine for a
  single spoken clip (tens to low hundreds of KB).
- `/display` builds a temporary `URL.createObjectURL(new Blob([bytes]))`, feeds it to the
  `<audio>` element, and revokes it once playback ends. Nothing server-side, nothing on
  disk, ever.
- The operator's own "Replay" affordance keeps the bytes in memory for the duration of
  that review turn only (not persisted once a new question starts).
- Conversation history (`liveAiMemory`) already only stores text — this change doesn't
  touch it, it just stops a parallel copy of the *audio* from ever hitting the filesystem.

### 4.4 Chat data model

Replaces the current single-in-flight-turn `LiveAiState` shape with a real message list:

```ts
export type LiveAiRole = "user" | "assistant";
export type LiveAiReviewStatus = "pending" | "approved" | "rejected";

export interface LiveAiMessage {
  id: string;
  role: LiveAiRole;
  text: string;
  createdAt: string;
  // Assistant messages only — irrelevant for user messages and for any
  // message created in conversational mode (nothing to review there).
  reviewStatus?: LiveAiReviewStatus;
  ttsStatus?: AsyncStatus;
  hasPlayedOnStage?: boolean;
}

export type LiveAiMode = "typed" | "conversational";

export interface LiveAiState {
  messages: LiveAiMessage[];
  mode: LiveAiMode;
  draftQuestion: string;       // current text in the input box
  generationStatus: AsyncStatus; // in-flight ask() call
  isListening: boolean;          // conversational mode's recording state
  error: string | null;
}
```

`GeneratedAudio` becomes transient (never stored in `LiveAiMessage` or the Zustand
store beyond the current playback) — it lives only as long as a play/replay action needs
it in memory.

---

## 5. API surface (additions/changes)

```
POST   /api/live-ai/ask          UNCHANGED — { question } -> { answer }
POST   /api/live-ai/speak        CHANGED   — { text } -> raw audio/mpeg bytes
                                             (was: -> { id, url, text } + a saved file)
POST   /api/live-ai/transcribe   NEW       — multipart audio blob -> { text }
                                             (ElevenLabs Scribe)
GET    /api/live-ai/history      NEW       — reads liveAiMemory.recall({ threadId, resourceId })
                                             -> { messages: {role, text, createdAt}[] }
                                             (filters to user/assistant, flattens text parts)
```

No changes to `/api/library`, `/api/conversations`, `/api/responses`, `/api/audio-files`,
or anything under `src/mastra/**`.

---

## 6. Phases & tasks

Each task is meant to be built and verified independently, in order — matching how
Phase 2 was built (Agent → Ingestion → Tools → Instance → Frontend → TTS, one sub-step
at a time with a verification step before moving on).

### Phase 3.1 — Chat UI + data model rework (typed mode only) ✅ complete
- [x] Add `LiveAiMessage` type (§4.4); rework the `liveAi` store slice from single-turn
      fields to `messages: LiveAiMessage[]` (`mode`/`isListening` deferred to 3.4, when
      they're actually consumed — no sense carrying unused fields until then).
- [x] Rebuild `LiveAiPanel.tsx` as a scrollable message list + bottom input bar with a
      send icon (replacing the single Q&A card); Enter sends, Shift+Enter would newline.
- [x] Distinct bubble styling for `user` (right-aligned, tinted) vs `assistant`
      (left-aligned, outlined) messages.
- [x] Approve/Regenerate/Reject/Play-on-Stage controls render inline on the latest
      `pending`/`approved` assistant message only; older messages show a static
      `✓ Approved` / `✓ Played on stage` / `✗ Rejected` badge, no actions.
- [x] `OperatorPanel.tsx` left column reworked to a proper flex/min-h-0 fill so the
      chat's own internal scroll region works and the input bar stays pinned.
- **Verified** in the browser end to end: multiple questions stack as a running log;
  Approve → GENERATING → Play on Stage → SPEAKING → ends → ONLINE all still broadcast
  live to `/display` exactly as before; Reject marks a message rejected in place and
  re-enables input; Regenerate marks the old draft rejected and appends a fresh pending
  reply without losing history; input correctly disables/re-enables around the review
  lifecycle.

### Phase 3.2 — In-memory audio (no disk persistence) ✅ complete
- [x] `/api/live-ai/speak` returns raw `audio/mpeg` bytes directly — the response body
      *is* the audio; no `{id, url, text}` envelope, no file ever written. The client
      already has the text (it sent it) and mints its own `id` client-side.
- [x] `GeneratedAudio` drops `url` for `bytes: ArrayBuffer`.
- [x] `PLAY_GENERATED_AUDIO` now carries those bytes; `CoraController` builds a
      temporary `blob:` URL and plays it exactly like any other source.
- [x] Blob URL lifecycle handled correctly at every teardown path, not just "ended" —
      `AudioPlayer.stop()` only fires a native `pause` event (indistinguishable from a
      resumable Pause), so revocation is driven by a tracked `currentBlobUrlRef`
      released on natural end, on `stopPlayback()` (the kill-switch), on a new
      `playResponse`/`playAudioNow` call superseding it, and on unmount — not by
      listening for a "stop" event that doesn't exist.
- [x] Removed the now-dead `public/audio/generated/` directory (including leftover
      files from earlier manual testing).
- **Verified** in the browser with a real display tab: Approve → GENERATING → Play on
  Stage → SPEAKING → ends → ONLINE all still work with zero bytes ever touching disk;
  Replay re-uses the in-memory bytes without re-calling ElevenLabs; the kill-switch
  (Stop) mid-speech correctly halts audio and releases the blob URL; no console errors,
  no orphaned files.
- **Bug found post-3.6 and fixed**: `stopPlayback()` (the kill-switch path) revoked the
  blob URL *before* pausing the `<audio>` element — while the element's `src` still
  referenced the just-invalidated blob, touching `currentTime` on it made Chromium
  raise a native media error, which surfaced as CORA spuriously going
  "TEMPORARILY UNAVAILABLE" right after an interrupted turn (e.g. mid-transcription of
  the next question). Fixed by reordering to `audioManager.stop()` *then*
  `releaseCurrentBlobUrl()` — `playAudioNow`/`playResponse` never had this bug since
  they immediately point `src` at a new source rather than re-touching the stale one.
  Reproduced (kill-switch mid-SPEAKING) and confirmed fixed: state now returns cleanly
  to ONLINE with no delayed error, and a follow-up turn immediately after completes
  normally.

### Phase 3.3 — Chat history survives refresh ✅ complete
- [x] New `GET /api/live-ai/history` using `liveAiMemory.recall({ threadId, resourceId })`
      — reads `message.content.content` (Mastra's already-flattened plain text),
      falling back to joining `text` parts if that's ever empty; filters to
      user/assistant roles only.
- [x] On `LiveAiPanel` mount, fetch and seed `messages[]` from it — guarded so it never
      clobbers a turn already in progress (checks the store's live message count right
      before appending, not just at effect-start).
- [x] Loaded assistant messages are marked settled (`approved` + `hasPlayedOnStage:
      true`) regardless of position, since there's no way to know post-refresh whether
      an old answer was actually approved in its original session — only genuinely new
      turns in this session are ever actionable.
- **Verified** in the browser: refreshing `/operator` rebuilt the full multi-turn chat
  log from `mastra.db`, including both drafts of an earlier Regenerate as separate
  turns (exactly per decision #10 — Mastra's memory has no "rejected" concept, so both
  just appear as history); a brand-new question sent after the reload correctly
  appends with live Approve/Regenerate/Reject, distinct from the read-only loaded
  turns above it.

### Phase 3.4 — Mode toggle + mic button (capture only, no AI wiring yet) ✅ complete
- [x] "Type a Question" / "Conversational" toggle in the panel header — `LiveAiState`
      gains `mode: "typed" | "conversational"`; both modes share the one chat log per
      decision #7, the toggle only changes which input controls are shown.
- [x] Input-device picker (`navigator.mediaDevices.enumerateDevices()`, filtered to
      `audioinput`) so the operator selects the sound-card/mixer input as the mic
      source; labels only populate once mic permission has been granted once.
- [x] Mic button beside the send button, visible only in Conversational mode:
      click-to-toggle (not press-and-hold, per decision #4) start/stop recording via
      `MediaRecorder` against the selected device. The same button also doubles as the
      kill-switch (reusing `sendStop`) whenever `coraState !== "IDLE"` for any reason —
      the morph the original design called for, even though nothing can drive CORA into
      those states from voice yet (that's 3.5/3.6).
      Starting a recording calls `sendListen()` so `/display` visibly shows LISTENING
      too, not just the operator's own preview.
- [x] Blob URL lifecycle for the recorded clip handled the same way as the generated-
      audio bytes in 3.2 — revoked on a new recording, and on unmount.
- **Verified**: mode toggle switches the input row correctly; the device picker lists
  inputs; clicking the mic button correctly calls `getUserMedia`/`MediaRecorder`, and
  a denied/blocked permission degrades cleanly (clear inline error, no stuck state, can
  retry) rather than crashing.
  **Known gap**: this session's browser-automation pane blocks real microphone access
  by policy, so actual audio capture from a live input device (the mixer → sound card
  path) could not be exercised here — only the code path, UI states, and graceful
  failure handling were verified. This needs a real run on the operator's own machine
  with the actual audio interface connected before trusting it live.

### Phase 3.5 — Speech-to-text ✅ complete
- [x] `POST /api/live-ai/transcribe` — accepts a multipart `file` field, calls
      ElevenLabs Scribe (`ELEVENLABS_STT_MODEL_ID`, default `scribe_v1`), returns
      `{ text }`.
- [x] On toggle-off, the recorded clip is sent to `/transcribe` and the resulting text
      is fed straight into the existing `ask()` — the same function typed mode uses, so
      a conversational turn goes through the same Approve/Regenerate/Reject review as
      typed for now (mode-aware auto-chain skipping approval is Phase 3.6, not this).
      A brief "Transcribing…" bubble covers the gap between stopping the recording and
      the LLM call actually starting.
- **Verified** via a self-contained round-trip (this session's browser pane blocks real
  microphone access, so a live spoken test wasn't possible): generated a clip through
  the already-working `/api/live-ai/speak`, fed it into the new `/transcribe` endpoint,
  and got back the original sentence back near-verbatim (case/punctuation normalized,
  as expected for STT). Also verified `/transcribe`'s error paths (no file, empty file
  → clean 400s) and, in the browser, that a denied/blocked `getUserMedia` call degrades
  to a clear inline error with the mic button immediately ready to retry — no stuck
  state — and that typed mode is completely unaffected by any of this.
  **Same known gap as 3.4**: needs a real run with an actual microphone/audio interface
  to confirm live speech transcribes accurately, not just the round-trip plumbing.

### Phase 3.6 — Auto-chain for conversational mode ✅ complete
- [x] `ask()` checks the live `mode` (read fresh at the moment the answer arrives, not
      captured when the question was sent, so switching modes mid-question can't leave
      a turn half-approved) and, in Conversational mode, immediately hands the new
      assistant message to a new `autoRespond()`: approve → `GENERATE` → TTS → broadcast
      play, with zero clicks. Typed mode is completely untouched — same `ask()`, same
      pending-review path as before. `generateAudio` now returns the `GeneratedAudio`
      (or `null` on failure) instead of only patching the message, so both the manual
      Approve flow and `autoRespond` can share it without duplicating the TTS call.
- [x] Mic button kill-switch and barge-in prevention needed no new code — Phase 3.4
      already built both (`micBusy`/`handleMicClick` react to `coraState`), they just
      had nothing to exercise them from voice until this phase wired the auto-chain.
- **Verified** end-to-end with a real display tab, using typed input in Conversational
  mode (this session still can't access a real mic, but per the design, typed input in
  Conversational mode goes through the exact same `ask()` → `autoRespond()` path a
  transcribed one would): sent a question and, with no clicks at all, watched
  THINKING → PREPARING RESPONSE → SPEAKING → ONLINE complete on `/display`, and the
  chat log show "✓ Played on stage" directly — no Approve/Regenerate/Reject ever
  appeared. Also fired a second question and hit the kill-switch mid-SPEAKING: audio
  cut immediately, state returned to ONLINE, and the mic button was instantly ready to
  listen again, not stuck.

### Phase 3.7 — Polish ✅ complete
- [x] Live mic-level meter (`MicLevelMeter`) while recording — a small canvas bar sourced
      from an `AnalyserNode` on the same `MediaStream` `MediaRecorder` captures, using
      the same canvas + `requestAnimationFrame` pattern as `CoraWaveform` but as its own
      minimal component rather than reusing it directly (`CoraWaveform` is hard-wired to
      `coraState === "SPEAKING"` for audience-facing playback — a distinct concern from
      confirming the operator's mixer/sound-card input is actually picking up sound).
      Cosmetic only — recording still works if the `AudioContext`/`AnalyserNode` setup
      fails for any reason.
- [x] Inline "🎙 Listening…" chat-log bubble (alongside the existing "Transcribing…" one
      from 3.5) so the operator gets clear, chat-log-local feedback distinct from the
      shared `CoraStateIndicator` text used elsewhere in the app.
- [x] Chosen input device persists via `localStorage` (`handleSelectDevice`), read back
      on mount — falls back cleanly to "Default microphone" if storage is unavailable or
      the stored id doesn't match a currently-listed device.
- **Verified**: full typecheck/lint clean; in the browser, mode toggle, device picker,
  and the mic-denied error path (which now also exercises the new
  `AudioContext`/`AnalyserNode` setup code path inside the same try block) all still
  degrade gracefully with no console errors or regressions to the existing chat flow.
  The level meter and device-ID persistence read/write logic were verified directly
  (`localStorage` round-trip, mount-time read) rather than end-to-end with a real mic,
  since this sandbox's fake input device doesn't expose a stable non-empty `deviceId` —
  needs a real run with actual hardware to see the meter move and the picker remember a
  real device.

This closes out Phase 3 in full — CORA now has a working speech-to-speech
conversational mode end to end, alongside the typed/approved fallback, on top of the
fully-offline Phase 1 prerecorded runtime.

---

## 7. Known risks & tradeoffs

- **Cascaded-pipeline latency**: realistically 3–8 seconds of silence between the mic
  toggling off and CORA starting to speak (STT + LLM + TTS, sequential). This is the
  known cost of decision #3 (keeping the custom voice). Streaming TTS-as-text-generates
  or a faster STT could shave this down later if it feels too slow live — not in scope
  for the first working version.
- **Agent memory includes rejected drafts** (decision #10): if the operator regenerates
  or rejects an answer in typed mode, the agent's own context for *future* answers still
  includes that discarded turn, since `agent.generate()` persists to memory regardless of
  operator approval. This is a pre-existing Phase 2 characteristic, not something Phase 3
  introduces — it just becomes visible once refreshed history reads from the same memory.
- **`BroadcastChannel` payload size**: posting raw audio bytes tab-to-tab (§4.3) is fine
  for a single spoken sentence (tens–low hundreds of KB) but would not scale to long-form
  audio — not a concern for CORA's expected answer length, worth remembering if answers
  ever get much longer.
- **Physical audio routing** (mixer → sound card → laptop input, and CORA's spoken output
  back out to the venue PA) is an AV setup concern outside this app's code — the app only
  needs the correct system input *device* selected; getting CORA's output back through
  the PA is a laptop-audio-routing question for the event's AV setup, not something built
  here.
