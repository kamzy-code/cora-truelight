import type { MastraVector } from "@mastra/core/vector";
import type { ChunkMetadata, ChunkRecord, SearchHit, VectorIndex } from "@/src/knowledge/types";

/** Adapts any Mastra vector store (LibSQL locally, MongoDB Atlas in the cloud) to the VectorIndex port. */
/** Mastra types its metadata filter strictly; ours is a plain record of the equality filters we use. */
type QueryFilter = NonNullable<Parameters<MastraVector["query"]>[0]["filter"]>;

export class MastraVectorIndex implements VectorIndex {
  constructor(
    private readonly store: MastraVector,
    private readonly indexName: string
  ) {}

  async ensure(dimension: number): Promise<void> {
    const existing = await this.store.listIndexes();
    if (existing.includes(this.indexName)) {
      const stats = await this.store.describeIndex({ indexName: this.indexName });
      if (stats.dimension !== dimension) {
        throw new Error(
          `Index "${this.indexName}" has dimension ${stats.dimension} but the embedder produces ${dimension}. Re-run with --rebuild.`
        );
      }
      return;
    }
    await this.store.createIndex({ indexName: this.indexName, dimension });
  }

  async upsert(records: ChunkRecord[]): Promise<void> {
    if (records.length === 0) return;
    await this.store.upsert({
      indexName: this.indexName,
      vectors: records.map((r) => r.vector),
      ids: records.map((r) => r.id),
      metadata: records.map((r) => ({ ...r.metadata })),
    });
  }

  async remove(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.store.deleteVectors({ indexName: this.indexName, ids });
  }

  async search(vector: number[], topK: number, filter?: Record<string, unknown>): Promise<SearchHit[]> {
    const results = await this.store.query({ indexName: this.indexName, queryVector: vector, topK, ...(filter ? { filter: filter as QueryFilter } : {}) });
    return results.map((r) => ({ score: r.score, metadata: r.metadata as unknown as ChunkMetadata }));
  }

  async reset(): Promise<void> {
    const existing = await this.store.listIndexes();
    if (existing.includes(this.indexName)) await this.store.deleteIndex({ indexName: this.indexName });
  }
}
