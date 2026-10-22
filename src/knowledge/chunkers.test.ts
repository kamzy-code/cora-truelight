import { describe, expect, it } from "vitest";
import { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";
import { KindAwareChunker } from "@/src/knowledge/adapters/KindAwareChunker";
import { MarkdownSectionChunker } from "@/src/knowledge/adapters/MarkdownSectionChunker";
import { KnowledgeRetriever } from "@/src/knowledge/KnowledgeRetriever";
import { doc, FakeEmbedder, FakeIndex, MemoryManifest, StaticSource } from "@/src/knowledge/testing/fakes";
import type { ChunkMetadata, SearchHit, VectorIndex } from "@/src/knowledge/types";

/** Stand-in for the size-based splitter: one piece per paragraph. */
const byParagraph = { id: "para", chunk: async (t: string) => t.split(/\n\n+/).map((s) => s.trim()).filter(Boolean) };

describe("MarkdownSectionChunker", () => {
  const md = `---ignored---\n# Guide\n\nIntro line.\n\n## Frequently asked questions\n\n### Is it free?\n\nYes, it is free.\n\n### What number can I call?\n\nCall +234 901 049 4622.\n`;

  it("makes each heading + body its own passage, keeping the heading with its answer", async () => {
    const out = await new MarkdownSectionChunker(byParagraph).chunk(md);
    expect(out).toContain("### Is it free?\n\nYes, it is free.");
    expect(out).toContain("### What number can I call?\n\nCall +234 901 049 4622.");
    expect(out.some((c) => c.includes("Is it free") && c.includes("901"))).toBe(false); // topics are never mixed
  });

  it("drops headings that have no body of their own, and keeps text that precedes the first heading", async () => {
    const out = await new MarkdownSectionChunker(byParagraph).chunk(md);
    expect(out).not.toContain("## Frequently asked questions");
    const withPreamble = await new MarkdownSectionChunker(byParagraph).chunk("Preamble text.\n\n## A\n\nBody A.");
    expect(withPreamble[0]).toBe("Preamble text.");
  });

  it("splits an oversized section instead of dropping or truncating it, repeating the heading on every piece", async () => {
    const big = `## Big topic\n\n${"word ".repeat(100)}\n\n${"more ".repeat(100)}`;
    const out = await new MarkdownSectionChunker(byParagraph, 200).chunk(big);
    expect(out.length).toBe(2);
    expect(out.every((c) => c.startsWith("## Big topic\n\n"))).toBe(true);
    expect(out.join(" ")).toContain("more more");
  });

  it("puts the fallback's identity in its own, so tuning either re-processes reviewed documents", () => {
    expect(new MarkdownSectionChunker({ id: "a", chunk: async () => [] }, 350).id).toBe("sections:350:a");
    expect(new MarkdownSectionChunker({ id: "b", chunk: async () => [] }, 350).id).not.toBe("sections:350:a");
  });

  it("never returns nothing for a document that has text but no headings", async () => {
    expect(await new MarkdownSectionChunker(byParagraph).chunk("Just a plain paragraph.")).toEqual(["Just a plain paragraph."]);
  });
});

describe("KindAwareChunker", () => {
  const reviewed = { id: "sections", chunk: async () => ["R"] };
  const other = { id: "recursive", chunk: async () => ["O"] };
  const chunker = new KindAwareChunker({ reviewed }, other);

  it("picks the splitter, and reports the identity, by document kind", async () => {
    expect(await chunker.chunk("x", "reviewed")).toEqual(["R"]);
    expect(await chunker.chunk("x", "page")).toEqual(["O"]);
    expect(chunker.idFor("reviewed")).toBe("sections");
    expect(chunker.idFor("sermon")).toBe("recursive");
  });
});

describe("changing how ONE kind is chunked", () => {
  it("re-processes only documents of that kind — not the whole knowledge base", async () => {
    const embedder = new FakeEmbedder();
    const index = new FakeIndex();
    const manifest = new MemoryManifest();
    const sources = [
      new StaticSource("s", [doc("page1", "page text", "s", { kind: "page" }), doc("rev1", "reviewed text", "s", { kind: "reviewed" })]),
    ];
    const run = (reviewedId: string) =>
      new IngestionPipeline({
        chunker: new KindAwareChunker({ reviewed: { id: reviewedId, chunk: async (t) => [t] } }, { id: "recursive", chunk: async (t) => [t] }),
        embedder, index, manifest,
      }).run(sources);

    await run("sections:v1");
    const second = await run("sections:v2"); // the reviewed strategy changed; the page strategy did not
    expect(second.counts).toMatchObject({ updated: 1, unchanged: 1 });
  });
});

describe("KnowledgeRetriever — verified facts can't be crowded out", () => {
  const meta = (text: string, priority: "reviewed" | "standard"): ChunkMetadata => ({
    text, docId: text, sourceId: "s", title: `T-${text}`, kind: priority === "reviewed" ? "reviewed" : "sermon", priority, contentHash: "h", ingestedAt: "now",
  });

  it("includes a reviewed passage that the general search didn't surface at all", async () => {
    // 30 near-identical sermon posts fill the general results; the verified fact is only reachable through the reviewed filter
    const sermons: SearchHit[] = Array.from({ length: 30 }, (_, i) => ({ score: 0.5 - i * 0.001, metadata: meta(`sermon ${i}`, "standard") }));
    const verified: SearchHit = { score: 0.42, metadata: meta("Church address: Wesley Building", "reviewed") };
    const index: VectorIndex = {
      ensure: async () => {}, upsert: async () => {}, remove: async () => {}, reset: async () => {},
      search: async (_v, topK, filter) => (filter?.priority === "reviewed" ? [verified] : sermons.slice(0, topK)),
    };
    const out = await new KnowledgeRetriever(new FakeEmbedder(), index, { minScore: 0.36, topK: 5, reviewedBoost: 0.05, reservedReviewed: 2 }).search("church address");
    expect(out.map((p) => p.text)).toContain("Church address: Wesley Building"); // held a slot despite 30 higher-scoring sermons
    expect(out).toHaveLength(5); // …and the result is still topK, not topK + reserved
  });

  it("does not reserve a slot for a reviewed passage that is below the relevance floor", async () => {
    const weak: SearchHit = { score: 0.2, metadata: meta("unrelated reviewed text", "reviewed") };
    const index: VectorIndex = {
      ensure: async () => {}, upsert: async () => {}, remove: async () => {}, reset: async () => {},
      search: async (_v, _k, filter) => (filter?.priority === "reviewed" ? [weak] : []),
    };
    const out = await new KnowledgeRetriever(new FakeEmbedder(), index, { minScore: 0.36, topK: 5, reviewedBoost: 0.05, reservedReviewed: 2 }).search("capital of France");
    expect(out).toEqual([]); // nothing relevant is still reported as nothing relevant
  });
});
