# Placeholder audio

Everything under `responses/` is generated, not recorded: `scripts/generate-tone-wav.mjs`
reads `src/data/responses.json` and synthesizes a short sine tone per entry (frequency
chosen by category, duration scaled to the response's text length) so the full audio
pipeline — load, play, analyse, waveform, state transitions — is verifiable without any
real recordings.

The text in `src/data/responses.json`, `src/data/guests.json`, and `src/data/event.json`
is placeholder copy too. It's written to be plausible enough to demo the operator UI and
CORA's response categories, not final content.

This whole folder is gitignored except this file — audio is local content, not source.
Drop new files in here and they show up in the operator's file picker
(`GET /api/audio-files`) with no other setup.

## Replacing with real content

The library is MongoDB-backed now (see the root README), so day-to-day content changes —
adding a real recording, renaming a response, building a conversation out of several
files — happen through the **operator dashboard** (`/operator`), not by hand-editing JSON.
`src/data/responses.json` only matters as the one-time bootstrap seed
(`scripts/migrate-to-mongo.mjs`) and the last-resort offline fallback before any database
has ever been reachable — editing it after the fact doesn't affect a running app.

1. Record real CORA audio and drop the file anywhere under `public/audio/`.
2. In the operator dashboard, create or extend a conversation and pick that file — this
   is what actually creates/updates the response document in MongoDB.
3. `public/audio/test/intro.mp3` is a separate manual test file used during early
   development — unrelated to the response library, safe to remove once no longer needed.

Regenerate placeholder tones at any time with:

```bash
node scripts/generate-tone-wav.mjs
```
