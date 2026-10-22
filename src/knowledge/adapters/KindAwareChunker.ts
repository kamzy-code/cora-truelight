import type { Chunker, DocumentKind } from "@/src/knowledge/types";

interface Splitter {
  readonly id: string;
  chunk(text: string): Promise<string[]>;
}

/**
 * Chooses how to split a document by what kind of document it is: staff-written reviewed Markdown is split by
 * heading (one topic per passage); everything else — scraped pages, sermons, uploads — by size. Each kind reports
 * its own identity, so changing one strategy only re-processes documents of that kind.
 */
export class KindAwareChunker implements Chunker {
  constructor(
    private readonly byKind: Partial<Record<DocumentKind, Splitter>>,
    private readonly defaultSplitter: Splitter
  ) {}

  private pick(kind: DocumentKind): Splitter {
    return this.byKind[kind] ?? this.defaultSplitter;
  }

  idFor(kind: DocumentKind): string {
    return this.pick(kind).id;
  }

  chunk(text: string, kind: DocumentKind): Promise<string[]> {
    return this.pick(kind).chunk(text);
  }
}
