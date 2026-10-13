import { getKnowledge } from "@/src/knowledge/container";
import type { DocumentKind, SyncRun } from "@/src/knowledge/types";

export interface KnowledgeStatus {
  totalDocuments: number;
  totalChunks: number;
  byKind: Partial<Record<DocumentKind, number>>;
  lastRun: SyncRun | null;
  /** Readable manifest problems (e.g. the store is unreachable) rather than an exception. */
  problem: string | null;
}

/** Summary of what the knowledge base holds and how the last sync went — for the admin page. */
export async function getKnowledgeStatus(): Promise<KnowledgeStatus> {
  try {
    const { entries, lastRun } = await getKnowledge().manifest.read();
    const list = Object.values(entries);
    const byKind: KnowledgeStatus["byKind"] = {};
    for (const e of list) byKind[e.kind] = (byKind[e.kind] ?? 0) + 1;
    return { totalDocuments: list.length, totalChunks: list.reduce((n, e) => n + e.chunkCount, 0), byKind, lastRun, problem: null };
  } catch (error) {
    return { totalDocuments: 0, totalChunks: 0, byKind: {}, lastRun: null, problem: error instanceof Error ? error.message : "Unknown error" };
  }
}
