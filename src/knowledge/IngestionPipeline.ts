import { createHash } from "node:crypto";
import type {
  Chunker,
  ChunkRecord,
  DocumentSource,
  Embedder,
  Manifest,
  ManifestStore,
  SourceDocument,
  SyncRun,
  VectorIndex,
} from "@/src/knowledge/types";

const EMBED_BATCH_SIZE = 64;

export interface PipelineDeps {
  chunker: Chunker;
  embedder: Embedder;
  index: VectorIndex;
  manifest: ManifestStore;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface RunOptions {
  /** Drop the whole index and manifest first — needed when the embedding model (dimension) changes. */
  rebuild?: boolean;
}

/**
 * Keeps the vector index in step with the sources: embeds only what changed,
 * removes what disappeared, and never lets one broken source or document take
 * the rest down. Crucially, a source that FAILS to read is left untouched —
 * a flaky network or missing checkout must never be mistaken for "all of this
 * source's documents were deleted".
 */
export class IngestionPipeline {
  private readonly now: () => Date;
  private readonly log: (message: string) => void;

  constructor(private readonly deps: PipelineDeps) {
    this.now = deps.now ?? (() => new Date());
    this.log = deps.log ?? (() => {});
  }

  async run(sources: DocumentSource[], options: RunOptions = {}): Promise<SyncRun> {
    const { index, manifest: store, embedder } = this.deps;
    const startedAt = this.now().toISOString();
    const errors: SyncRun["errors"] = [];
    const counts = { added: 0, updated: 0, unchanged: 0, removed: 0, failed: 0 };

    if (options.rebuild) await index.reset();
    await index.ensure(embedder.dimension);
    const manifest: Manifest = options.rebuild ? { entries: {}, lastRun: null } : await store.read();

    // 1. Read every source; remember which ones succeeded.
    const readOk = new Set<string>();
    const documents: SourceDocument[] = [];
    for (const source of sources) {
      try {
        const docs = await source.read();
        documents.push(...docs);
        readOk.add(source.id);
        this.log(`read ${source.label}: ${docs.length} document(s)`);
      } catch (error) {
        counts.failed++;
        errors.push({ scope: source.id, message: errorMessage(error) });
        this.log(`FAILED to read ${source.label}: ${errorMessage(error)}`);
      }
    }

    // 2. Add/update changed documents.
    const seen = new Set<string>();
    for (const doc of documents) {
      seen.add(doc.id);
      const hash = this.hashOf(doc);
      const existing = manifest.entries[doc.id];
      if (existing?.hash === hash) {
        counts.unchanged++;
        continue;
      }
      try {
        const chunkCount = await this.indexDocument(doc, hash, existing?.chunkCount ?? 0);
        manifest.entries[doc.id] = {
          docId: doc.id,
          sourceId: doc.sourceId,
          title: doc.title,
          kind: doc.kind,
          hash,
          chunkCount,
          updatedAt: this.now().toISOString(),
        };
        if (existing) counts.updated++;
        else counts.added++;
      } catch (error) {
        counts.failed++;
        errors.push({ scope: doc.id, message: errorMessage(error) });
        this.log(`FAILED ${doc.id}: ${errorMessage(error)}`);
      }
    }

    // 3. Remove documents that vanished — only from sources we actually read.
    for (const entry of Object.values(manifest.entries)) {
      if (seen.has(entry.docId) || !readOk.has(entry.sourceId)) continue;
      try {
        await index.remove(chunkIds(entry.docId, 0, entry.chunkCount));
        delete manifest.entries[entry.docId];
        counts.removed++;
      } catch (error) {
        counts.failed++;
        errors.push({ scope: entry.docId, message: errorMessage(error) });
      }
    }

    const run: SyncRun = {
      startedAt,
      finishedAt: this.now().toISOString(),
      status: counts.failed === 0 ? "ok" : readOk.size === 0 ? "failed" : "partial",
      counts,
      errors: errors.slice(0, 50),
    };
    manifest.lastRun = run;
    await store.write(manifest);
    return run;
  }

  /** Includes this kind's chunker identity + the embedder's, so changing either re-processes only what it affects. */
  private hashOf(doc: SourceDocument): string {
    return createHash("sha256")
      .update(
        JSON.stringify([doc.title, doc.text, doc.kind, doc.priority, doc.url ?? "", this.deps.chunker.idFor(doc.kind), this.deps.embedder.id])
      )
      .digest("hex");
  }

  private async indexDocument(doc: SourceDocument, hash: string, previousChunkCount: number): Promise<number> {
    const { chunker, index } = this.deps;
    const pieces = (await chunker.chunk(doc.text, doc.kind)).filter((p) => p.trim().length > 0);
    if (pieces.length === 0) throw new Error("document has no extractable text");

    // The title rides along into the embedding so a chunk is findable by what it's *about*, not just its body.
    const vectors = await this.embedBatched(pieces.map((p) => `${doc.title}\n\n${p}`));
    const ingestedAt = this.now().toISOString();
    const records: ChunkRecord[] = pieces.map((text, i) => ({
      id: chunkIds(doc.id, i, i + 1)[0],
      vector: vectors[i],
      metadata: {
        text,
        docId: doc.id,
        sourceId: doc.sourceId,
        title: doc.title,
        kind: doc.kind,
        priority: doc.priority,
        url: doc.url,
        contentHash: hash,
        ingestedAt,
      },
    }));
    await index.upsert(records);
    // A shorter document leaves orphaned trailing chunks behind — clear them.
    if (previousChunkCount > pieces.length) await index.remove(chunkIds(doc.id, pieces.length, previousChunkCount));
    return pieces.length;
  }

  private async embedBatched(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
      out.push(...(await this.deps.embedder.embed(texts.slice(i, i + EMBED_BATCH_SIZE))));
    }
    return out;
  }
}

export function chunkIds(docId: string, from: number, to: number): string[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => `${docId}#${from + k}`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
