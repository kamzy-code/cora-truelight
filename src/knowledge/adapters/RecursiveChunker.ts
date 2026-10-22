import { MDocument } from "@mastra/rag";

/** Recursive character splitting via @mastra/rag — small overlapping chunks keep each retrieved passage focused. */
export class RecursiveChunker {
  readonly id: string;

  constructor(
    private readonly maxSize = 500,
    private readonly overlap = 50
  ) {
    this.id = `recursive:${maxSize}:${overlap}`;
  }

  async chunk(text: string): Promise<string[]> {
    const chunks = await MDocument.fromText(text, {}).chunk({
      strategy: "recursive",
      maxSize: this.maxSize,
      overlap: this.overlap,
    });
    return chunks.map((c) => c.text);
  }
}
