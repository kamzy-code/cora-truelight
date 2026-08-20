# Placeholder audio

Everything under `responses/` is generated, not recorded: `scripts/generate-tone-wav.mjs`
reads `src/data/responses.json` and synthesizes a short sine tone per entry (frequency
chosen by category, duration scaled to the response's text length) so the full audio
pipeline — load, play, analyse, waveform, state transitions — is verifiable without any
real recordings.

The text in `src/data/responses.json`, `src/data/guests.json`, and `src/data/event.json`
is placeholder copy too. It's written to be plausible enough to demo the operator UI and
CORA's response categories, not final content.

## Replacing with real content

1. Record real CORA audio for each entry in `src/data/responses.json` and drop it in
   `public/audio/responses/<id>.<ext>`, updating each entry's `audioUrl` if the filename
   or extension changes.
2. Update the `text`/`title` fields in `src/data/responses.json`, `guests.json`, and
   `event.json` with real UPSCALE content.
3. `public/audio/test/intro.mp3` is a separate manual test file used during Tasks 1.2-1.3
   development — unrelated to the response library, safe to remove once no longer needed.

Regenerate placeholder tones at any time with:

```bash
node scripts/generate-tone-wav.mjs
```
