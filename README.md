# CORA

CORA is an interactive AI event-host media runtime built for UPSCALE 2026. It drives two
synchronized browser tabs — an **operator control panel** and a **cinematic on-stage
display** — so a human operator can trigger prerecorded host responses (or, later, a live
AI-generated one) and have CORA visibly "come alive" on screen: listening, thinking, then
speaking, with a reactive orb and waveform.

The core design principle: **prerecorded playback works with zero internet/AI dependency.**
Everything needed for a live event — the response library, playback, cross-tab sync —
runs entirely local-first. An optional LLM → operator-approval → TTS pipeline (Phase 2)
extends it for live Q&A without that path ever being required for the show to go on.

See [`plan.md`](plan.md) for the full technical spec and [`design.md`](design.md) for the
visual design system.

## Architecture at a glance

- **`/operator`** — the control panel. Search/browse conversations and standalone
  responses, manage the library (create/edit/delete conversations and responses, toggle
  "Quick Response"), and send playback commands. Never plays audio itself.
- **`/display`** — the sole audio owner. A sparse, cinematic view of CORA (orb + waveform +
  state) meant for the venue's screen/projector. Executes commands from the operator and
  mirrors its own state back.
- The two tabs sync via **`BroadcastChannel`** — no server, no WebSocket, same-origin only.
  See `src/cora/broadcastChannel.ts`.
- The response/conversation library is **MongoDB-backed** with a **local-first fallback**:
  - `src/cora/ResponseRouter.ts` seeds an in-memory cache from bundled JSON at import time
    (works with zero network before any fetch resolves), then layers in live data from
    `GET /api/library`.
  - That route reads Mongo and, on success, refreshes a snapshot file (`cache/`, gitignored);
    on Mongo failure it serves that snapshot instead of erroring — the app stays fully
    playable read-only if the database goes down mid-event.
  - Mutations (create/edit/delete) require Mongo and fail with a clear `503` if it's down;
    they never silently write to the fallback cache.
  - An operator mutation broadcasts `LIBRARY_UPDATED` so the display tab refetches live,
    with no manual reload needed.

## Getting started

### Prerequisites

- Node.js (see `package.json` for tooling versions) and npm
- Docker (for local MongoDB)

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env.local
```

CORA is designed to run against **local** MongoDB, not Atlas — this is what preserves the
zero-internet-dependency guarantee during a live event. Only point `MONGODB_URI` at a
remote cluster if you understand you're trading that away.

### 3. Start MongoDB

```bash
docker compose up -d mongo
```

### 4. Seed the library

One-time (but safely re-runnable) migration of the bundled placeholder responses into Mongo:

```bash
node scripts/migrate-to-mongo.mjs
```

### 5. Run the dev server

```bash
npm run dev
```

Open two tabs: [http://localhost:3000/operator](http://localhost:3000/operator) and
[http://localhost:3000/display](http://localhost:3000/display) (the display tab needs one
click to unlock audio — browsers require a user gesture before autoplay).

## Project structure

```
app/
  operator/, display/     route pages
  api/                     library, responses, conversations, audio-files route handlers
src/
  cora/                    state machine, BroadcastChannel glue, response/conversation router
  audio/                   AudioPlayer / AudioAnalyzer / AudioManager (Web Audio pipeline)
  components/
    cora/                  orb, waveform, state indicator (shared by both tabs)
    operator/              operator dashboard UI (browser, dialogs, controls)
  store/                   Zustand store
  lib/                     MongoDB client, zod schemas, offline snapshot cache
  data/                    bundled placeholder seed content (responses/guests/event)
  types/                   shared TypeScript types
scripts/
  migrate-to-mongo.mjs     seeds src/data/responses.json into MongoDB
  generate-tone-wav.mjs    regenerates the placeholder sine-tone audio files
public/audio/              audio files referenced by responses — see public/audio/README.md
```

## Content

Audio files live in `public/audio/**` and are never uploaded through the app — the
operator's file picker only ever lists what's already on disk there
(`GET /api/audio-files`), and a response's `audioUrl` is just a reference to one of those
files. Adding new audio means dropping the file into `public/audio/` and picking it when
creating or extending a conversation in the operator UI.

`public/audio/**` itself is gitignored (see `public/audio/README.md` for the placeholder
content it currently holds) — audio is local content, not source, and doesn't belong in
version control.

## Scripts

- `npm run dev` — start the Next.js dev server (Turbopack)
- `npm run build` / `npm run start` — production build/serve
- `npm run lint` — ESLint
- `node scripts/migrate-to-mongo.mjs` — seed/re-sync the bundled responses into MongoDB
- `node scripts/generate-tone-wav.mjs` — regenerate placeholder sine-tone audio
