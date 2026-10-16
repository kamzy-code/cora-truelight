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

---

## 8. Phase 4 — CORA as a public, scalable AI assistant

Context: the Truelight Glory House product brief (`CORA_Product_Description_for_Claude_Code.docx`)
reframes CORA from a UPSCALE stage tool into one reusable companion for the ministry; events
(WCC 2026, Nov 11–15, is the first) are configuration, not a separate product. Phases 1–3 are
kept intact and become the **admin/event** surface.

### 8.1 Locked decisions

| # | Decision | Choice |
|---|---|---|
| 1 | Main product | Public conversational AI: text, TTS, and speech-to-speech (what Phase 3 built). No per-answer approval — safety comes from grounding + rate limits. |
| 2 | Prerecorded / operator / display | Admin-only, event-only. Behind admin auth. Runs on the event laptop against local Mongo (offline-first guarantee preserved). |
| 3 | Source of truth for facts | The vector knowledge base (no separate structured event tables). Freshness handled via metadata (`sourceUrl`, `fetchedAt`, `contentHash`), dated/expiring announcements, and re-sync. |
| 4 | Website ingestion | **From the website's code repo**, not a headless crawler. truelightgloryhouse.com is a client-rendered Vite/React SPA with its content hardcoded in JS (no CMS, sitemap or API) — the HTTP response is an empty shell. Exact extraction method (AST text extraction vs. a `content.json` exported by the site) chosen after inspecting the repo. |
| 5 | Hosting | Vercel + managed services. Ingestion runs as a separate job (not in a serverless function). |
| 6 | Data layer on Vercel | **Revised:** Turso/libSQL for the vector index + conversation memory (no new adapter — Mastra's libSQL stores take a remote URL), MongoDB Atlas for app data, hosted embeddings (OpenRouter) replacing local fastembed, Upstash Redis for rate limits/usage counters. |
| 7 | Visitor accounts | None. Anonymous signed httpOnly cookie → per-visitor thread. Optional sign-in is a later, opt-in feature. |
| 8 | Admin auth | Google sign-in restricted to an email allowlist; server-side checks on every protected route. |
| 9 | Bot / abuse protection | Cloudflare Turnstile + per-cookie and per-IP rate limits. |
| 10 | Voice for public users | Architecturally open to everyone, but **feature-flagged OFF** until ElevenLabs is upgraded (see 8.2). Public launches text-first. |

### 8.2 Budget reality (drives the design)

- **ElevenLabs is on the free plan** (to be upgraded to Pro later). Free credits are tiny —
  on the order of a few dozen spoken answers per month total, shared with TTS *and* Scribe
  STT, and the same pool the on-stage event mode draws from. Free-tier terms (commercial
  use, voice cloning availability, concurrency) must be verified against the account.
  → Public voice stays behind a flag; a global credit counter protects the event reserve.
- **OpenRouter has no paid budget.** Free (`:free`) models have hard daily request caps and
  uneven tool-calling support; a small one-time credit purchase unlocks far higher limits and
  a small paid model (e.g. gpt-4o-mini) costs a fraction of a cent per answer. The model is
  an env var (`LIVE_AI_MODEL`), so this is a config decision, not a code one.
  → The app must tolerate model rate-limit errors gracefully (friendly message, fallback).
- **Degradation tiers**, enforced by a global usage counter: (A) text + voice → (B) text only
  (voice flag off, or credit cap reached) → (C) static fallback page with official contacts
  and links when the AI is unavailable or over budget.

### 8.3 Rate limiting & abuse (first-class requirement)

- Per visitor (cookie) **and** per IP: ~15 messages / 10 min, ~100 / day, 1 request in flight.
- Voice endpoints stricter: recordings ≤ 30 s, input ≤ 500 chars, answers capped (~4 sentences)
  to bound TTS cost.
- Turnstile verified before the first message; Redis-backed (works on serverless).
- Global daily/monthly caps with automatic tier downgrade (8.2).
- Friendly `429` responses with `Retry-After`; never raw errors.
- Prompt-injection posture: retrieved/imported text is data, never instructions; the agent
  states uncertainty and points to official contacts instead of guessing.
- Chat text retained for a limited period only (retention TBD, default 30 days); audio is
  never stored (Phase 3.2 guarantee carries over). Privacy notice on the public page.

### 8.4 Target shape

```
Public visitor (/)                          Admin (login)
  chat UI (text + mic + TTS playback)         /admin   knowledge sources, sync status,
        │  anonymous cookie → thread id               announcements
        ▼                                             /operator, /display (events)
  /api/chat/* ── rate limit + Turnstile ──▶ Mastra agent ──▶ KB search (Atlas vector)
        │            usage/budget counter        │                 ▲
        ▼                                         ▼                 │
  /api/chat/speak, /transcribe (flagged)    LLM (OpenRouter)   ingestion job
        ElevenLabs                                              (site repo + uploads
                                                                 + announcements)
```

`/api/live-ai/*` stays for the operator (human-in-loop) flow; the public app gets its own
`/api/chat/*` so the two trust levels never share a route.

### 8.5 Phases & tasks

Each phase is built and verified before the next, as in Phase 3. 4.1–4.3 run on the current
local stack; the cloud data-layer move is isolated in 4.4.

- [x] **4.1 Public chat at `/`** ✅ — built and verified.
  - Shared chat UI extracted from `LiveAiPanel` into `src/components/chat/` (`ChatBubble`,
    `ChatComposer`, `MicLevelMeter`, `icons`, and the `useMicCapture` hook); the operator
    panel now uses them too (regression-checked: typed flow, Approve/Regenerate/Reject,
    mode toggle, device picker).
  - `/` is now the public chat (`PublicChat` + `usePublicChat`): own thread per visitor,
    local audio playback (no BroadcastChannel/coraStore), click-to-toggle mic that morphs
    into a kill switch, per-message "Listen", "Voice replies" toggle. A spoken question
    gets a spoken answer; a typed question is only spoken if voice replies are on.
  - `/api/chat/{ask,history,speak,transcribe,config}`. Visitor identity = HMAC-signed
    httpOnly cookie (`lib/visitor.ts`); thread/resource ids derive only from it. `speak`
    only voices text carrying a server-issued, visitor-bound token — it is not a free TTS
    endpoint. Voice is gated by `PUBLIC_VOICE_ENABLED` (server-side; 503 when off).
  - New `coraPublicAgent` (grounded, "never guess", injection-aware, pastoral/medical
    redirect) + `src/config/cora.ts` (identity/copy; grows in 4.2).
  - Verified: per-visitor memory + isolation, forged cookie → fresh visitor, token
    checks (missing/forged/cross-visitor all rejected), input caps, history after refresh,
    TTS playback end-to-end, kill switch mid-speech and mid-thinking (no spurious error,
    no late reply), mobile layout, `tsc`/`eslint`/`next build` clean.
  - **Not verified here (needs a real mic):** live recording → Scribe on the public page
    (same capture hook as the operator's; round-trip already proven in Phase 3.5).
  - Known gaps, by design: no rate limiting yet (4.3); the KB still holds only the
    UPSCALE doc so Truelight questions get "I'm not sure" until 4.5; small layout shift
    while history/voice config load.
- [x] **4.2 De-hardcode persona & config** ✅ — both agents build their system prompt from pure,
  tested functions (`mastra/instructions.ts`) using `config/cora.ts` (org, timezone, event
  name from `CORA_EVENT_NAME`); no UPSCALE/WCC literals remain in code. Instructions are
  dynamic per request: today's date (Africa/Lagos) + live announcements.
- [x] **4.3 Guardrails & budget** ✅ — built, unit-tested (31 tests) and verified live.
  - Ports & adapters under `src/server/`: `CounterStore` (Memory / Upstash REST),
    `FixedWindowRateLimiter`, `ServiceBudget` (tiers full → text_only → offline from daily
    LLM / monthly TTS+STT caps, plus maintenance and voice switches), `BotVerifier`
    (Turnstile / disabled), signed-value helpers, and one `PublicGuard` that every public
    route calls (tier → human check → rate limits → spend reservation). Adapters are chosen
    only in `server/container.ts` (composition root); everything else depends on interfaces.
  - Limits are tunable via `RATE_<POLICY>="limit/window"` and `BUDGET_*` env vars
    (`config/limits.ts`). Voice fails closed in production if no bot check is configured.
  - `/api/chat/verify` (Turnstile → visitor-bound hour-long cookie), `/api/chat/feedback`
    ("Report a problem", token-bound to real CORA answers, stored in Mongo),
    `DELETE /api/chat/history` ("Clear" deletes the visitor's server thread).
  - UI: offline fallback panel with official links, human-check widget, 429/offline/voice
    codes re-sync the config, report + clear controls. Config call fails open.
  - Verified live: forged/missing human cookie → 403, real Cloudflare siteverify with their
    test keys, per-visitor 429 with `Retry-After`, per-IP read limit, maintenance mode →
    503 OFFLINE + fallback UI, report stored in Mongo.
  - Not verified: Upstash adapter against a real Redis (unit-tested against a mocked REST
    API only); a real (non-test) Turnstile challenge.
  - **Finding to fix in 4.5:** with only the UPSCALE document indexed, CORA answered a WCC
    schedule question with an invented time instead of saying it wasn't sure. The prompt
    rule alone is not enough — retrieval must be gated (no relevant result ⇒ explicit
    "no information" signal) and regression-tested once the real knowledge base exists.
- [x] **4.4 Cloud data layer** ✅ — config plumbing built; hosted embeddings verified live.
  - **Decision change:** hosted vectors + conversation memory use **Turso (libSQL)** instead of
    Atlas Vector Search — Mastra's `LibSQLStore`/`LibSQLVector` already speak remote libSQL, so it
    is `MEMORY_DB_URL/TOKEN` + `KB_VECTOR_URL/TOKEN` with no new adapter or dependency. MongoDB
    stays for app data (announcements, reports, audit, prerecorded library, sync status).
  - `KB_EMBEDDER=openrouter` (hosted, 1536-dim, same key as the chat model) vs local fastembed
    (now lazily imported so serverless never loads the native runtime). The vector index
    refuses a dimension mismatch with a clear "re-run with --rebuild" message.
  - Verified live: hosted embeddings → fresh vector DB → correct retrieval; dimension guard
    refuses the 384/1536 mix. **Scores are model-specific** (local: relevant ≥0.64 / irrelevant
    ≤0.59; hosted: 0.52 vs 0.06), so `npm run knowledge:calibrate` re-derives `KB_MIN_SCORE`.
  - Not verified: a real remote Turso database (only the local-file path and the config
    mapping are tested), Upstash against a live Redis.
- [x] **4.5 Knowledge layer & website ingestion** ✅ — verified on the real site and model.
  - `src/knowledge/`: ports (source, chunker, embedder, vector index, manifest) + adapters;
    `IngestionPipeline` is incremental (content hash incl. chunker/embedder identity),
    removes vanished docs, isolates per-document failures, and **never deletes a source's data
    when that source fails to read**. 9 pipeline tests with in-memory fakes.
  - `WebsiteRepoSource` reads the website *code*: route→page→component graph from `App.jsx`,
    JSX/data text extraction via the TypeScript AST (no new dependency; filters class names,
    CSS, form plumbing, UI errors), 722 sermons from the Telegram archive, citation URLs per
    route. A strict allow-list means `.env`, `Code.gs`, session files etc. are never opened
    (tested with planted secrets).
  - Reviewed knowledge (`knowledge/reviewed/wcc-2026.md`, the confirmed facts) is tagged
    `reviewed` and outranks extracted text (retrieval boost); `data/` uploads still work.
  - Real run: 739 documents / 841 passages (15 pages, 722 sermons, reviewed + uploaded);
    incremental re-run = 739 unchanged in 8 s.
  - **Retrieval gating** (fixes the hallucination found in 4.3): measured scores — relevant
    questions 0.64–0.82, irrelevant 0.50–0.59 — so `KB_MIN_SCORE=0.62`; below it the tool
    returns an explicit "nothing relevant, don't guess" signal. `npm run eval:chat` (live,
    8 cases) passes 8/8: correct WCC times, venue, maps link, honest about unconfirmed
    speakers/fees, answers general questions, resists prompt injection.
  - Announcements (`src/announcements/`): store port (Mongo/memory), service (publication
    time + author, expiry validation, audit trail), caching reader that serves stale data
    if Mongo is down. Verified end-to-end: publishing changed CORA's answer for day 1 only
    (day 2 correctly unchanged); archiving reverted it.
  - Knowledge sync: `npm run knowledge:sync [-- --rebuild]`, plus admin "Sync now" through a
    `SyncTrigger` port (local in-process / GitHub `repository_dispatch` / unavailable).
  - Findings along the way: model followed tool output over system-prompt announcements
    until the prompt was restructured (announcements next to the rules + an explicit
    "check them first, even if worded differently" step); `instanceof` is unreliable across
    reloaded modules (name-based checks used); dev hot-reload keeps stale `globalThis`
    singletons (restart after editing service classes).
  - Not verified: ingestion triggered through GitHub dispatch (mocked only); the `$VAR`-style
    env-expansion gotcha is documented in `auth/passcode.ts`.
- [x] **4.6 Admin** ✅ — auth, protection and content pages.
  - `src/server/auth/`: permission table (admin/editor), signed JWT sessions (`jose`, 8 h,
    httpOnly, `__Host-` in production), Google OIDC helpers (PKCE, state, nonce, JWKS-verified
    ID token, email allowlist), scrypt passcode sign-in for the offline event laptop, login
    throttling, view-only **display link**, `authorize()` with Origin/CSRF checks.
  - Root `proxy.ts` redirects/401s early; **every** protected handler (13 existing + all new
    admin APIs) also calls `authorize()`; admin pages re-check permissions themselves.
  - Admin UI: overview (service tier, knowledge, live announcements, reports, recent
    activity), knowledge status + sync, announcements (draft/publish/archive/expiry),
    reports queue, event tools (operator/display + display-link generator).
  - Verified live with curl (signed out → 307/401 everywhere; passcode 401/200; CSRF 403;
    display cookie opens `/display` + `GET /api/library` only; brute force → 429; logout
    invalidates; admin APIs/pages work signed in). 96 unit tests overall.
  - Not verified: real Google sign-in (needs OAuth credentials); admin pages were checked by
    rendered-HTML assertions rather than in the browser pane (it can't sign in without typing
    the passcode). Session is 8 h with no sliding refresh — sign in before an event.
- [x] **4.7 Deploy readiness** ✅ — code and docs done; the actual deployment is yours to run.
  - Security headers (CSP framing/forms/objects/media, nosniff, frame deny, referrer,
    permissions, HSTS) and `no-store` on API/admin; structured logger that redacts secrets
    (adopted across the public/admin routes); `/privacy` (retention shown from config);
    `/api/health` (status only) + `/api/admin/health` (detail) + a System-checks card in the
    admin overview; retention job `npm run purge:threads` (visitor threads only, tested);
    `.github/workflows/knowledge-sync.yml` (dispatch/manual/nightly sync + nightly purge);
    `docs/RUNBOOK.md` (deploy, env reference, operations, degradation, voice enablement, event
    day, rollback); README rewritten for the product.
  - Verified: production build passes; production server: voice fails closed without a bot
    check, cookies `Secure; HttpOnly; SameSite=Lax`, missing signing secret ⇒ refuses (500)
    instead of falling back; CSP does not break the page or audio playback.
  - Not verified: the GitHub workflow has never run (YAML parses; needs secrets/vars set),
    Vercel deployment itself, the CSP in Safari/iOS.
- [ ] **4.8 Enable public voice** — deliberately NOT done: it needs the ElevenLabs upgrade.
  The code path (flag, budgets, Turnstile requirement, per-visitor/IP limits) is built and
  exercised; follow RUNBOOK §6 to switch it on.

- [x] **4.9 Settings & Team** ✅ — built after launch-readiness at the owner's request.
  - **Settings** (`src/settings/`, admin only): voice, maintenance, human-check switches and the three
    spend caps are edited live (no redeploy), stored in Mongo, audited with a before→after summary, and
    cached briefly (own-process changes apply instantly; other instances within 10 s). Environment
    stays in charge where safety needs it: `CORA_MAINTENANCE_MODE=true` forces maintenance on and the admin
    cannot switch it off; the human check can't be switched on without Turnstile keys; in production voice
    still requires the human check. `ServiceBudget` and `PublicGuard` now read settings per request.
    If the database is down the last known (else environment) values are used — never a silent "voice on".
  - **Team** (`src/team/`, admin only): per-person accounts with generated passcodes shown once (only a
    salted scrypt hash is stored), roles (admin/editor), deactivate/reactivate, reset passcode, and
    self-service passcode change. Sign-in = username + passcode (separate per-username and per-IP throttles,
    identical response/cost for unknown users) or Google (a Team record governs, even over the env allowlist).
    The old shared event passcode still works with no database. Team sessions are re-checked on every request
    (`getSession`), so deactivation and role changes apply immediately, not at session expiry. Rules that
    prevent lock-out: can't demote/deactivate yourself, can't remove the last active admin. Everything is
    audited (including each sign-in) and no passcode or hash ever enters the log. Bootstrap/recovery:
    `npm run admin:create-user`.
  - Also closed: the proxy now bounces *editors* from `/operator` and `/display` (they previously only got
    refused at the API level).
  - Verified live (scratch DB): Settings — each switch/cap changes the public API at once, invalid input
    rejected, env maintenance lock holds (409); Team — 48 checks (sign-in, editor vs admin boundaries, instant
    deactivation and role change on an existing cookie, self-protection, last-admin protection, reset,
    own-passcode change, per-username throttle, audit contains no secrets); CLI bootstrap; smoke test now 65
    checks. Unit tests: 113 → 153.
  - Not verified: Google sign-in for a Team member (no OAuth credentials); multi-instance cache lag
    (documented TTLs only).
  - **Incident worth knowing:** these live tests briefly wrote test data to the real local `cora` database
    (a scratch `mongod` couldn't bind because Docker's `cora-mongo` was up). Only the new, empty-by-design
    `team`/`settings`/`audit_log` collections were affected (cleaned; the prerecorded library was untouched).
    Tests now run against `MONGODB_DB=cora_scratch`.

### 8.6 Open items

- Path/URL of the Truelight website repo (needed for 4.5).
- Verified facts the KB must carry before launch: venue address/map pin, dates and times,
  speakers, official links and contacts — someone at Truelight must confirm these; CORA must
  not present unverified details as fact.
- Named content owner / reviewer / publisher during WCC.
- Privacy notice wording and chat-retention period.
- OpenRouter credit purchase (or accepted free-model limits) and ElevenLabs upgrade timing.

### 8.7 Findings from inspecting the website repo (truelight-glory-house)

- Stack: Vite + React 19 + React Router, 8 routes (`/`, `/about`, `/contact`, `/units`,
  `/sermons`, `/events`, `/wcc`, `/support`), ~6k lines, deployed on Vercel. No CMS.
- Content lives in: `src/components/data.js` (mission/vision/values, history, pastor bio,
  contact), JSX text and inline arrays in `src/pages/*.jsx` (events list in `Event.jsx`),
  and `public/telegram-messages/audio_messages.json` (722 sermon entries: title text +
  `t.me` link, produced by `telegram-scrapper.js`).
- **Ingestion implication (4.5):** extract JSX text/literals per route via a Babel/TS AST
  walk, import `data.js` directly, and chunk the sermon JSON (title/focus/speaker/date +
  link as metadata). Output is generated documents, never edited by hand.
- **Fact conflict — resolved by the owner (2026-10-13):** the website's `Event.jsx` lists
  WCC sessions as 8:00 AM–12:00 PM / 5:00 PM–9:00 PM at "Main Auditorium"; the product brief
  says 9:00 AM / 5:00 PM at Foret Event Center, Owerri. **The brief is correct for WCC 2026**
  (Nov 11–15, 2026). The website entry is outdated and should be corrected in the site repo;
  until then the WCC facts live in a reviewed CORA knowledge document that takes precedence
  over the extracted `Event.jsx` text (KB docs carry a `priority`/`reviewed` flag so the
  agent prefers reviewed sources when they disagree). Still to verify with Truelight: exact
  map pin and official contact details.
- **Security issues found in that repo (not CORA's code; reported to the owner):** a
  Telegram login session file tracked in git and served publicly from `public/`, Telegram
  API credentials and an Apps Script admin password hardcoded in tracked files, in a repo
  that is public on GitHub. CORA must never ingest or copy these; the extractor will
  allow-list source paths (pages, `data.js`, sermon JSON) and skip everything else.
