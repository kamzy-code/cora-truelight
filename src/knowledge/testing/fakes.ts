import type {
  Chunker,
  ChunkRecord,
  DocumentSource,
  Embedder,
  Manifest,
  ManifestStore,
  SearchHit,
  SourceDocument,
  VectorIndex,
} from "@/src/knowledge/types";
import { EMPTY_MANIFEST } from "@/src/knowledge/types";

/** In-memory test doubles for the knowledge ports. */

export class FakeChunker implements Chunker {
  constructor(private readonly id = "fake-chunker") {}
  idFor(): string {
    return this.id;
  }
  async chunk(text: string): Promise<string[]> {
    return text.split(/\n\n+/).map((s) => s.trim()).filter(Boolean);
  }
}

export class FakeEmbedder implements Embedder {
  readonly dimension = 3;
  calls = 0;
  constructor(readonly id = "fake-embedder") {}
  async embed(texts: string[]): Promise<number[][]> {
    this.calls += texts.length;
    return texts.map((t) => [t.length, t.split(" ").length, 1]);
  }
}

export class FakeIndex implements VectorIndex {
  records = new Map<string, ChunkRecord>();
  dimension: number | null = null;
  async ensure(dimension: number) {
    if (this.dimension !== null && this.dimension !== dimension) throw new Error("dimension mismatch");
    this.dimension = dimension;
  }
  async upsert(records: ChunkRecord[]) {
    for (const r of records) this.records.set(r.id, r);
  }
  async remove(ids: string[]) {
    for (const id of ids) this.records.delete(id);
  }
  async search(): Promise<SearchHit[]> {
    return [];
  }
  async reset() {
    this.records.clear();
    this.dimension = null;
  }
}

export class MemoryManifest implements ManifestStore {
  manifest: Manifest = { ...EMPTY_MANIFEST, entries: {} };
  async read() {
    return structuredClone(this.manifest);
  }
  async write(manifest: Manifest) {
    this.manifest = structuredClone(manifest);
  }
}

export class StaticSource implements DocumentSource {
  constructor(
    readonly id: string,
    private docs: SourceDocument[] | Error,
    readonly label = id
  ) {}
  set(docs: SourceDocument[] | Error) {
    this.docs = docs;
  }
  async read(): Promise<SourceDocument[]> {
    if (this.docs instanceof Error) throw this.docs;
    return this.docs;
  }
}

export function doc(id: string, text: string, sourceId = "s1", extra: Partial<SourceDocument> = {}): SourceDocument {
  return { id, sourceId, title: `Title ${id}`, text, kind: "page", priority: "standard", ...extra };
}
