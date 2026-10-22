import type { Embedder, VectorIndex } from "@/src/knowledge/types";

export interface RetrieverConfig {
  /** Hits scoring below this are treated as "not in the knowledge base". Tuned empirically per embedding model. */
  minScore: number;
  topK: number;
  /** Added to a reviewed passage's score so verified facts outrank equally-relevant extracted text. */
  reviewedBoost: number;
  /** Slots held for the best reviewed passages (those above the floor) whatever else scores higher. Keep below topK. */
  reservedReviewed: number;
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
    // Two searches, merged. The general one over-fetches (the reviewed boost and score floor apply afterwards). The
    // reviewed-only one guarantees that staff-verified passages are always candidates: a few hundred sermon posts or
    // a verbose website page can otherwise crowd a short, authoritative fact out of the top results.
    const [general, reviewed] = await Promise.all([
      this.index.search(vector, this.config.topK * 3),
      this.index.search(vector, this.config.topK, { priority: "reviewed" }),
    ]);
    const hits = [...reviewed, ...general];

    const seen = new Set<string>();
    const ranked = hits
      .filter((h) => h.score >= this.config.minScore)
      .map((h) => ({
        text: h.metadata.text,
        title: h.metadata.title,
        url: h.metadata.url,
        reviewed: h.metadata.priority === "reviewed",
        score: h.score,
      }))
      .sort((a, b) => this.rank(b) - this.rank(a))
      .filter((p) => (seen.has(p.text) ? false : (seen.add(p.text), true)));

    // Hold slots for the best verified passages first, then fill the rest by rank — so a verified fact is in the
    // answer's evidence even when enough higher-scoring website/sermon text exists to fill every slot on its own.
    const reserved = ranked.filter((p) => p.reviewed).slice(0, Math.min(this.config.reservedReviewed, this.config.topK));
    const rest = ranked.filter((p) => !reserved.includes(p)).slice(0, this.config.topK - reserved.length);
    return [...reserved, ...rest].sort((a, b) => this.rank(b) - this.rank(a));
  }

  private rank(p: Passage): number {
    return p.score + (p.reviewed ? this.config.reviewedBoost : 0);
  }
}
