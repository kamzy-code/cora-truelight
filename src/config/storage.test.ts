import { describe, expect, it } from "vitest";
import { memoryDbTarget, vectorDbTarget } from "@/src/config/storage";
import { createEmbedder } from "@/src/knowledge/embedderFactory";

describe("storage targets", () => {
  it("default to local SQLite files, and keep memory and vectors in separate databases", () => {
    expect(memoryDbTarget({})).toEqual({ url: "file:./mastra.db", authToken: undefined });
    expect(vectorDbTarget({})).toEqual({ url: "file:./mastra-vectors.db", authToken: undefined });
  });
  it("switch to hosted libSQL (Turso) purely by environment", () => {
    const env = { MEMORY_DB_URL: "libsql://mem.turso.io", MEMORY_DB_TOKEN: "t1", KB_VECTOR_URL: "libsql://vec.turso.io", KB_VECTOR_TOKEN: "t2" };
    expect(memoryDbTarget(env)).toEqual({ url: "libsql://mem.turso.io", authToken: "t1" });
    expect(vectorDbTarget(env)).toEqual({ url: "libsql://vec.turso.io", authToken: "t2" });
  });
});

describe("createEmbedder", () => {
  it("defaults to the local 384-dim embedder", () => {
    expect(createEmbedder({})).toMatchObject({ id: "fastembed:bge-small-en-v1.5", dimension: 384 });
  });
  it("selects hosted embeddings, with model and dimension in its identity (so changing either triggers a re-embed)", () => {
    const e = createEmbedder({ KB_EMBEDDER: "openrouter", OPENROUTER_API_KEY: "k" });
    expect(e).toMatchObject({ id: "openrouter:openai/text-embedding-3-small:1536", dimension: 1536 });
    expect(createEmbedder({ KB_EMBEDDER: "openrouter", OPENROUTER_API_KEY: "k", KB_EMBED_MODEL: "x/y", KB_EMBED_DIMENSION: "768" }).id).toBe("openrouter:x/y:768");
  });
  it("refuses hosted embeddings without an API key", () => {
    expect(() => createEmbedder({ KB_EMBEDDER: "openrouter" })).toThrow(/OPENROUTER_API_KEY/);
  });
});
