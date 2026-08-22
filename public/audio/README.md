# Audio content

Files in here are referenced by responses managed entirely through the **operator
dashboard** (`/operator`) — there's no bundled seed data or JSON-driven content anymore.
This whole folder is gitignored except this file — audio is local content, not source.

## Adding audio

1. Drop the audio file anywhere under `public/audio/` (e.g. `public/audio/responses/`).
2. It's immediately visible to the operator's file picker (`GET /api/audio-files`) — no
   restart or config needed.
3. In the operator dashboard, create or extend a conversation and pick that file — this is
   what actually creates the response document in MongoDB and makes it playable.

Deleting a response or conversation in the operator UI only removes the MongoDB
document(s) — it never deletes the underlying file here.

`public/audio/test/intro.mp3` is a leftover manual test file from early development,
unrelated to the response library — safe to remove.
