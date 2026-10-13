export interface ThreadLike {
  id: string;
  updatedAt: Date;
}

/** The slice of Mastra's memory API the purge needs (so it can be tested without a database). */
export interface ThreadStore {
  listThreads(args: { perPage: false }): Promise<{ threads: ThreadLike[] }>;
  deleteThread(id: string): Promise<void>;
}

export interface PurgeOptions {
  olderThanDays: number;
  now?: Date;
  dryRun?: boolean;
}

export interface PurgeResult {
  considered: number;
  deleted: string[];
  failed: string[];
}

/**
 * Deletes visitor conversations idle for longer than the retention period.
 * Only threads whose id starts with `visitor:` are ever touched — the operator's
 * event thread and anything else is left alone.
 */
export async function purgeStaleThreads(store: ThreadStore, options: PurgeOptions): Promise<PurgeResult> {
  const cutoff = (options.now ?? new Date()).getTime() - options.olderThanDays * 86_400_000;
  const { threads } = await store.listThreads({ perPage: false });
  const visitorThreads = threads.filter((t) => t.id.startsWith("visitor:"));
  const stale = visitorThreads.filter((t) => new Date(t.updatedAt).getTime() < cutoff);

  const result: PurgeResult = { considered: visitorThreads.length, deleted: [], failed: [] };
  for (const thread of stale) {
    if (options.dryRun) {
      result.deleted.push(thread.id);
      continue;
    }
    try {
      await store.deleteThread(thread.id);
      result.deleted.push(thread.id);
    } catch {
      result.failed.push(thread.id);
    }
  }
  return result;
}
