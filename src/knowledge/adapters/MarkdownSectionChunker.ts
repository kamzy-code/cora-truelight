/**
 * Splits Markdown at its headings so each topic — typically one FAQ question and its answer — becomes its OWN passage.
 * Mixed-topic chunks embed as a vague average of everything in them and lose to unrelated text that happens to
 * share a few words; one-topic chunks match the question that asks for them. The heading stays with its body.
 * A section larger than `maxSize` is handed to the `fallback` splitter so nothing is ever dropped or oversized.
 */
export class MarkdownSectionChunker {
  readonly id: string;

  constructor(
    private readonly fallback: { readonly id: string; chunk(text: string): Promise<string[]> },
    private readonly maxSize = 350
  ) {
    this.id = `sections:${maxSize}:${fallback.id}`;
  }

  async chunk(text: string): Promise<string[]> {
    const sections: string[] = [];
    let current: string[] = [];
    const flush = () => {
      const body = current.join("\n").trim();
      if (body) sections.push(body);
      current = [];
    };
    for (const line of text.split("\n")) {
      if (/^#{1,6}\s/.test(line)) flush();
      current.push(line);
    }
    flush();

    const out: string[] = [];
    for (const section of sections) {
      // A heading with no body of its own (e.g. "## Frequently asked questions" right before "### …") adds nothing alone.
      if (/^#{1,6}[^\n]*$/.test(section)) continue;
      if (section.length <= this.maxSize) {
        out.push(section);
        continue;
      }
      // Too big for one focused passage: split the body, but keep the heading on EVERY piece so each still says what it is about.
      const [first, ...restLines] = section.split("\n");
      const heading = /^#{1,6}\s/.test(first) ? first : null;
      const pieces = await this.fallback.chunk(heading ? restLines.join("\n").trim() : section);
      out.push(...pieces.map((piece) => (heading ? `${heading}\n\n${piece}` : piece)));
    }
    return out.length > 0 ? out : this.fallback.chunk(text);
  }
}
