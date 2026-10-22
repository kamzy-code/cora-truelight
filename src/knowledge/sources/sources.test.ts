import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KnowledgeFolderSource } from "@/src/knowledge/sources/KnowledgeFolderSource";
import { LocalFilesSource } from "@/src/knowledge/sources/LocalFilesSource";
import { parseFrontMatter } from "@/src/knowledge/sources/frontMatter";
import { KnowledgeRetriever } from "@/src/knowledge/KnowledgeRetriever";
import { FakeEmbedder } from "@/src/knowledge/testing/fakes";
import type { ChunkMetadata, SearchHit, VectorIndex } from "@/src/knowledge/types";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "cora-kb-"));
  await mkdir(join(dir, "nested"), { recursive: true });
  await writeFile(join(dir, "a.md"), "---\ntitle: Official A\nurl: https://x/a\n---\nFact one.");
  await writeFile(join(dir, "nested", "b.md"), "No front matter here.");
  await writeFile(join(dir, "README.md"), "ignore me");
  await writeFile(join(dir, "empty.md"), "---\ntitle: Empty\n---\n   ");
  await writeFile(join(dir, "notes.txt"), "Plain text notes");
  await writeFile(join(dir, "image.png"), "not text");
});
afterAll(async () => rm(dir, { recursive: true, force: true }));

describe("parseFrontMatter", () => {
  it("parses a header and returns the body", () => {
    expect(parseFrontMatter("---\ntitle: T\nPriority: standard\n---\nBody")).toEqual({
      data: { title: "T", priority: "standard" },
      body: "Body",
    });
  });
  it("treats a file without a header as all body", () => {
    expect(parseFrontMatter("Just text")).toEqual({ data: {}, body: "Just text" });
  });
});

describe("KnowledgeFolderSource", () => {
  it("reads reviewed markdown recursively, marks it reviewed, skips README and empty files", async () => {
    const docs = await new KnowledgeFolderSource(dir).read();
    expect(docs.map((d) => d.id)).toEqual(["reviewed:a.md", "reviewed:nested/b.md"]);
    expect(docs[0]).toMatchObject({ title: "Official A", url: "https://x/a", priority: "reviewed", kind: "reviewed" });
    expect(docs[1].title).toBe("nested/b");
  });
  it("returns nothing (not an error) when the folder doesn't exist", async () => {
    expect(await new KnowledgeFolderSource(join(dir, "missing")).read()).toEqual([]);
  });
});

describe("LocalFilesSource", () => {
  it("reads supported files as standard-priority documents and ignores other types and README", async () => {
    const docs = await new LocalFilesSource(dir).read();
    expect(docs.map((d) => d.id).sort()).toEqual(["file:a.md", "file:empty.md", "file:nested/b.md", "file:notes.txt"]);
    expect(docs.every((d) => d.priority === "standard" && d.kind === "document")).toBe(true);
  });
});

describe("KnowledgeRetriever", () => {
  const meta = (text: string, priority: "reviewed" | "standard"): ChunkMetadata => ({
    text, docId: text, sourceId: "s", title: `T-${text}`, kind: "page", priority, contentHash: "h", ingestedAt: "now",
  });
  const indexReturning = (hits: SearchHit[]): VectorIndex => ({
    ensure: async () => {}, upsert: async () => {}, remove: async () => {}, reset: async () => {}, search: async () => hits,
  });
  const config = { minScore: 0.5, topK: 2, reviewedBoost: 0.05, reservedReviewed: 1 };

  it("returns nothing when no hit clears the score floor — the 'not in the knowledge base' signal", async () => {
    const r = new KnowledgeRetriever(new FakeEmbedder(), indexReturning([{ score: 0.49, metadata: meta("weak", "standard") }]), config);
    expect(await r.search("q")).toEqual([]);
  });

  it("boosts reviewed passages above equally relevant extracted ones, and respects topK", async () => {
    const hits: SearchHit[] = [
      { score: 0.72, metadata: meta("extracted", "standard") },
      { score: 0.70, metadata: meta("reviewed", "reviewed") },
      { score: 0.60, metadata: meta("third", "standard") },
    ];
    const out = await new KnowledgeRetriever(new FakeEmbedder(), indexReturning(hits), config).search("q");
    expect(out.map((p) => p.text)).toEqual(["reviewed", "extracted"]);
    expect(out[0].reviewed).toBe(true);
  });

  it("does not let a reviewed passage outrank a far more relevant extracted one", async () => {
    const hits: SearchHit[] = [
      { score: 0.9, metadata: meta("very relevant", "standard") },
      { score: 0.55, metadata: meta("barely relevant reviewed", "reviewed") },
    ];
    const out = await new KnowledgeRetriever(new FakeEmbedder(), indexReturning(hits), config).search("q");
    expect(out[0].text).toBe("very relevant");
  });

  it("de-duplicates identical passages", async () => {
    const hits: SearchHit[] = [
      { score: 0.8, metadata: meta("same", "standard") },
      { score: 0.79, metadata: meta("same", "standard") },
    ];
    expect(await new KnowledgeRetriever(new FakeEmbedder(), indexReturning(hits), config).search("q")).toHaveLength(1);
  });
});
