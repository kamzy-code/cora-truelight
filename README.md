# CORA

CORA is the digital companion for **Truelight Glory House**: a public conversational AI
(text, text-to-speech and speech-to-speech) grounded in the church's own knowledge, plus an
admin console and an offline-first **event runtime** for on-stage use (WCC 2026 is the first
major event configured on it).

| Surface | What it is |
|---|---|
| `/` | The public chat — type, or tap the mic and talk. Anonymous, rate-limited, budget-capped. |
| `/admin` | Sign-in required. Knowledge status & sync, announcements, reports, **Settings** (voice / maintenance / spend limits, live), **Team** (per-person accounts), event tools. |
| `/operator` + `/display` | The event runtime (below): prerecorded host responses + human-approved live AI, driving an on-stage display. Admin-only. |

**Where answers come from:** the knowledge base — the Truelight website (read from its source
repo), staff-reviewed documents in [`knowledge/`](knowledge/), and uploaded files — plus live
**announcements** that override older details. Reviewed facts outrank extracted text, and when
nothing relevant is found CORA says so instead of guessing.

New to the codebase? Start with [`docs/REVIEW-GUIDE.md`](docs/REVIEW-GUIDE.md) (map, how to test it, reading order).
Then: [`docs/RUNBOOK.md`](docs/RUNBOOK.md) (deploy, operate, event day) ·
[`v1-plan.md`](v1-plan.md) (architecture, decisions, what was verified) ·
[`.env.example`](.env.example) (every setting, commented).

## The event runtime

CORA also drives two synchronized browser tabs — an **operator control panel** and a **cinematic
on-stage display** — so a human operator can trigger prerecorded host responses (or a live,
human-approved AI answer) and have CORA visibly "come alive" on screen: listening, thinking, then
speaking, with a reactive orb and waveform.

The core design principle of this part: **prerecorded playback works with zero internet/AI
dependency.** Everything needed for a live event — the response library, playback, cross-tab
sync — runs entirely local-first.

See [`plan.md`](plan.md) for the original technical spec and [`design.md`](design.md) for the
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
  - All content — conversations and responses alike — is created, edited, and deleted
    entirely through the operator dashboard; there's no bundled seed data. `GET /api/library`
    is the only source `src/cora/ResponseRouter.ts`'s in-memory cache hydrates from.
  - That route reads Mongo and, on success, refreshes a snapshot file (`cache/`, gitignored);
    on Mongo failure it serves that snapshot instead of erroring — the app stays fully
    playable read-only if the database goes down mid-event (as long as it's reached Mongo
    successfully at least once since the server started).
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

### 4. Run the dev server

```bash
npm run dev
```

Open two tabs: [http://localhost:3000/operator](http://localhost:3000/operator) and
[http://localhost:3000/display](http://localhost:3000/display) (the display tab needs one
click to unlock audio — browsers require a user gesture before autoplay).

The library starts empty on a fresh database — drop some audio files into `public/audio/`
(see `public/audio/README.md`) and use "+ New Conversation" in the operator dashboard to
create your first content.

## Project structure

```
app/
  page.tsx                 the public chat
  admin/                   sign-in + admin console (knowledge, announcements, reports, event tools)
  operator/, display/      event runtime pages (admin-only)
  api/                     chat/ (public), admin/, live-ai/, library, responses, conversations, health
proxy.ts                   early auth redirects (every handler still authorizes itself)
src/
  server/                  security & infrastructure: auth, rate limiting, budgets, guards, health, retention
  knowledge/               ingestion pipeline, sources (website repo, reviewed docs, files), retrieval
  announcements/           announcement store/service, audit
  mastra/                  agents (public + operator), instructions builders, memory, vector store
  settings/                live runtime switches (voice, maintenance, human check, caps) — stored, audited, cached
  team/                    per-person admin accounts: passcode hashes, roles, lock-out protection
  config/                  deployment identity, limits, storage targets
  cora/                    state machine, BroadcastChannel glue, response/conversation router
  audio/                   AudioPlayer / AudioAnalyzer / AudioManager (Web Audio pipeline)
  components/
    cora/                  orb, waveform, state indicator (shared by both tabs)
    operator/              operator dashboard UI (browser, dialogs, controls)
  store/                   Zustand store
  lib/                     MongoDB client, zod schemas, offline snapshot cache, logger
  types/                   shared TypeScript types
public/audio/              audio files referenced by responses — see public/audio/README.md
knowledge/                 staff-reviewed documents that outrank extracted text (edited by PR)
docs/RUNBOOK.md            deployment, operations, event-day checklist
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
- `npm test` — unit tests (vitest)
- `npm run knowledge:sync [-- --rebuild]` — sync the knowledge base from its sources
- `npm run knowledge:calibrate` — measure retrieval scores and suggest `KB_MIN_SCORE`
- `npm run eval:chat` — live regression check of grounding/safety against the real model (costs a few LLM calls)
- `npm run purge:threads [-- --dry-run]` — delete visitor conversations past the retention period
- `npm run admin:hash-passcode -- "<passcode>"` — create `ADMIN_PASSCODE_HASH` for the offline sign-in
- `npm run smoke:security` — 52 pass/fail checks that the auth, CSRF and display-link protections hold on a running server
- `npm run admin:create-user -- --name "…" --username … --role admin` — create a Team member (first admin / lock-out recovery); prints a generated passcode once
