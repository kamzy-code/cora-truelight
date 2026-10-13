import type { Embedder, VectorIndex } from "@/src/knowledge/types";

export interface RetrieverConfig {
  /** Hits scoring below this are treated as "not in the knowledge base". Tuned empirically per embedding model. */
  minScore: number;
  topK: number;
  /** Added to a reviewed passage's score so verified facts outrank equally-relevant extracted text. */
  reviewedBoost: number;
}

export interface Passage {
  text: string;
  title: string;
  url?: string;
  reviewed: boolean;
  score: number;
}

/**
 * Finds passages relevant to a question — and, just as importantly, says
 * plainly when there are none. The "nothing relevant" case is a first-class
 * result rather than a weak match handed to the model, because a model given
 * an irrelevant passage will happily build an answer from it.
 */
export class KnowledgeRetriever {
  constructor(
    private readonly embedder: Embedder,
    private readonly index: VectorIndex,
    private readonly config: RetrieverConfig
  ) {}

  async search(query: string): Promise<Passage[]> {
    const [vector] = await this.embedder.embed([query]);
    // Over-fetch: the reviewed boost and score floor are applied after, so extra candidates are needed to rank from.
    const hits = await this.index.search(vector, this.config.topK * 3);

    const seen = new Set<string>();
    return hits
      .filter((h) => h.score >= this.config.minScore)
      .map((h) => ({
        text: h.metadata.text,
        title: h.metadata.title,
        url: h.metadata.url,
        reviewed: h.metadata.priority === "reviewed",
        score: h.score,
      }))
      .sort((a, b) => this.rank(b) - this.rank(a))
      .filter((p) => (seen.has(p.text) ? false : (seen.add(p.text), true)))
      .slice(0, this.config.topK);
  }

  private rank(p: Passage): number {
    return p.score + (p.reviewed ? this.config.reviewedBoost : 0);
  }
}
