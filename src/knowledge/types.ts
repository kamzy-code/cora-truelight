/**
 * The knowledge layer's vocabulary and ports. The pipeline and retriever
 * depend ONLY on these interfaces (dependency inversion): where documents come
 * from, how they're chunked/embedded, and where vectors live are all
 * swappable adapters — which is what lets the same code run on a laptop
 * (local embeddings, SQLite) and in the cloud (hosted embeddings, Atlas).
 */

export type DocumentKind = "page" | "sermon" | "reviewed" | "document";

/** Reviewed documents (staff-verified) outrank text merely extracted from the website when the two disagree. */
export type Priority = "reviewed" | "standard";

export interface SourceDocument {
  /** Stable across runs — the identity used to detect change and to remove stale vectors. */
  id: string;
  sourceId: string;
  title: string;
  text: string;
  kind: DocumentKind;
  priority: Priority;
  /** Public link for citation, when one exists. */
  url?: string;
}

/** Everything stored beside a vector; what the retriever hands back to the agent. */
export interface ChunkMetadata {
  text: string;
  docId: string;
  sourceId: string;
  title: string;
  kind: DocumentKind;
  priority: Priority;
  url?: string;
  contentHash: string;
  ingestedAt: string;
}

export interface ChunkRecord {
  id: string;
  vector: number[];
  metadata: ChunkMetadata;
}

export interface SearchHit {
  score: number;
  metadata: ChunkMetadata;
}

/** Where documents come from (website repo, reviewed folder, uploaded files…). */
export interface DocumentSource {
  readonly id: string;
  readonly label: string;
  read(): Promise<SourceDocument[]>;
}

export interface Chunker {
  /** Changing this string re-processes every document (it is part of the content hash). */
  readonly id: string;
  chunk(text: string): Promise<string[]>;
}

export interface Embedder {
  /** Likewise part of the content hash: switching embedding model re-embeds everything. */
  readonly id: string;
  readonly dimension: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface VectorIndex {
  /** Creates the index if missing; throws a clear error if it exists with a different dimension. */
  ensure(dimension: number): Promise<void>;
  upsert(records: ChunkRecord[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
  search(vector: number[], topK: number): Promise<SearchHit[]>;
  /** Drops the whole index (used by --rebuild). */
  reset(): Promise<void>;
}

export interface ManifestEntry {
  docId: string;
  sourceId: string;
  title: string;
  kind: DocumentKind;
  hash: string;
  chunkCount: number;
  updatedAt: string;
}

export interface SyncRun {
  startedAt: string;
  finishedAt: string;
  status: "ok" | "partial" | "failed";
  counts: { added: number; updated: number; unchanged: number; removed: number; failed: number };
  errors: { scope: string; message: string }[];
}

export interface Manifest {
  entries: Record<string, ManifestEntry>;
  lastRun: SyncRun | null;
}

/** What has been indexed, per document — so a re-run only does the work that changed, and the admin can show status. */
export interface ManifestStore {
  read(): Promise<Manifest>;
  write(manifest: Manifest): Promise<void>;
}

export const EMPTY_MANIFEST: Manifest = { entries: {}, lastRun: null };
