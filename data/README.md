# Live AI knowledge base

Drop UPSCALE-related source documents in here — `.pdf`, `.docx`, and `.md` are all
supported. The ingestion script (`src/mastra/ingest.ts`) reads everything in this folder
recursively, chunks it, embeds it locally (no API key needed — see `@mastra/fastembed`),
and stores it in a local vector index (`mastra-vectors.db`, gitignored, at the repo root).

This whole folder is gitignored except this file — the documents themselves are likely
proprietary event content, not source code.

Re-run ingestion any time the contents here change:

```bash
npx tsx src/mastra/ingest.ts
```

It's safe to re-run — chunks are upserted with deterministic ids derived from each file's
path, so re-ingesting updates existing vectors instead of duplicating them.
