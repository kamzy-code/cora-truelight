import { beforeEach, describe, expect, it } from "vitest";
import { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";
import { doc, FakeChunker, FakeEmbedder, FakeIndex, MemoryManifest, StaticSource } from "@/src/knowledge/testing/fakes";

let embedder: FakeEmbedder;
let index: FakeIndex;
let manifest: MemoryManifest;
const build = (e: FakeEmbedder = embedder) =>
  new IngestionPipeline({ chunker: new FakeChunker(), embedder: e, index, manifest, now: () => new Date("2026-11-01T00:00:00Z") });

beforeEach(() => {
  embedder = new FakeEmbedder();
  index = new FakeIndex();
  manifest = new MemoryManifest();
});

describe("IngestionPipeline", () => {
  it("indexes new documents with full metadata and records them in the manifest", async () => {
    const source = new StaticSource("s1", [doc("a", "one\n\ntwo", "s1", { url: "https://x/a", priority: "reviewed" })]);
    const run = await build().run([source]);

    expect(run.counts).toMatchObject({ added: 1, updated: 0, unchanged: 0, removed: 0, failed: 0 });
    expect(run.status).toBe("ok");
    expect([...index.records.keys()].sort()).toEqual(["a#0", "a#1"]);
    expect(index.records.get("a#0")!.metadata).toMatchObject({
      docId: "a",
      text: "one",
      url: "https://x/a",
      priority: "reviewed",
      kind: "page",
    });
    expect(manifest.manifest.entries.a.chunkCount).toBe(2);
    expect(manifest.manifest.lastRun?.status).toBe("ok");
  });

  it("does no embedding work for unchanged documents", async () => {
    const source = new StaticSource("s1", [doc("a", "one\n\ntwo")]);
    await build().run([source]);
    const callsAfterFirst = embedder.calls;
    const run = await build().run([source]);
    expect(run.counts.unchanged).toBe(1);
    expect(embedder.calls).toBe(callsAfterFirst);
  });

  it("re-indexes a changed document and clears orphaned trailing chunks when it shrinks", async () => {
    const source = new StaticSource("s1", [doc("a", "one\n\ntwo\n\nthree")]);
    await build().run([source]);
    expect(index.records.size).toBe(3);

    source.set([doc("a", "only one now")]);
    const run = await build().run([source]);
    expect(run.counts.updated).toBe(1);
    expect([...index.records.keys()]).toEqual(["a#0"]);
    expect(index.records.get("a#0")!.metadata.text).toBe("only one now");
  });

  it("removes documents that disappeared from a source that was read successfully", async () => {
    const source = new StaticSource("s1", [doc("a", "x"), doc("b", "y")]);
    await build().run([source]);
    source.set([doc("a", "x")]);
    const run = await build().run([source]);
    expect(run.counts.removed).toBe(1);
    expect([...index.records.keys()]).toEqual(["a#0"]);
    expect(manifest.manifest.entries.b).toBeUndefined();
  });

  it("NEVER deletes a source's documents when that source fails to read", async () => {
    const source = new StaticSource("s1", [doc("a", "x")]);
    await build().run([source]);

    source.set(new Error("network down"));
    const run = await build().run([source]);
    expect(run.status).toBe("failed");
    expect(run.counts.removed).toBe(0);
    expect(run.errors[0]).toMatchObject({ scope: "s1", message: "network down" });
    expect(index.records.has("a#0")).toBe(true); // still searchable
  });

  it("isolates a failing document and still indexes the others (status partial)", async () => {
    const source = new StaticSource("s1", [doc("empty", "   "), doc("good", "fine text")]);
    const run = await build().run([source]);
    expect(run.status).toBe("partial");
    expect(run.counts).toMatchObject({ added: 1, failed: 1 });
    expect(index.records.has("good#0")).toBe(true);
    expect(manifest.manifest.entries.empty).toBeUndefined(); // retried next run
  });

  it("only prunes the failed source's neighbours correctly: a healthy source still removes its own stale docs", async () => {
    const healthy = new StaticSource("healthy", [doc("h1", "x", "healthy"), doc("h2", "y", "healthy")]);
    const flaky = new StaticSource("flaky", [doc("f1", "z", "flaky")]);
    await build().run([healthy, flaky]);

    healthy.set([doc("h1", "x", "healthy")]);
    flaky.set(new Error("boom"));
    await build().run([healthy, flaky]);
    expect(index.records.has("h2#0")).toBe(false); // removed from healthy source
    expect(index.records.has("f1#0")).toBe(true); // preserved despite flaky failure
  });

  it("leaves documents alone for a source that is simply not part of this run", async () => {
    const files = new StaticSource("files", [doc("f1", "uploaded text", "files")]);
    const reviewed = new StaticSource("reviewed", [doc("r1", "reviewed text", "reviewed")]);
    await build().run([files, reviewed]);

    // A later run on a machine that has no `files` source at all (e.g. CI) must not remove its documents.
    const run = await build().run([reviewed]);
    expect(run.counts.removed).toBe(0);
    expect(index.records.has("f1#0")).toBe(true);
    expect(manifest.manifest.entries.f1).toBeDefined();
  });

  it("re-embeds everything when the embedder identity changes", async () => {
    const source = new StaticSource("s1", [doc("a", "x")]);
    await build().run([source]);
    const run = await build(new FakeEmbedder("another-model")).run([source]);
    expect(run.counts.updated).toBe(1);
  });

  it("--rebuild wipes the index and manifest first", async () => {
    const source = new StaticSource("s1", [doc("a", "x")]);
    await build().run([source]);
    index.records.set("stale#0", { id: "stale#0", vector: [0, 0, 0], metadata: {} as never });
    const run = await build().run([source], { rebuild: true });
    expect(run.counts.added).toBe(1);
    expect(index.records.has("stale#0")).toBe(false);
  });
});
