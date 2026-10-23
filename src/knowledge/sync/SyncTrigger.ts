import type { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";
import type { DocumentSource } from "@/src/knowledge/types";

export type SyncStartResult =
  | { started: true; mode: "local" | "github"; message: string }
  | { started: false; reason: "already_running" | "unavailable"; message: string };

/**
 * How an admin's "Sync now" turns into a sync. It differs by deployment: a
 * long-running host can run the pipeline itself; serverless cannot (no website
 * checkout, no local embeddings), so it asks CI to run it. The admin API only
 * knows this interface.
 */
export interface SyncTrigger {
  trigger(actor: string): Promise<SyncStartResult>;
}

/** Runs the pipeline in this process, in the background, one at a time. */
export class LocalSyncTrigger implements SyncTrigger {
  private running = false;

  constructor(
    private readonly createPipeline: () => IngestionPipeline | Promise<IngestionPipeline>,
    private readonly sources: () => DocumentSource[] | Promise<DocumentSource[]>
  ) {}

  async trigger(): Promise<SyncStartResult> {
    if (this.running) return { started: false, reason: "already_running", message: "A sync is already running." };
    this.running = true;
    // Fire and forget: progress and the outcome are recorded in the manifest, which the admin page polls.
    void (async () => {
      const pipeline = await this.createPipeline();
      await pipeline.run(await this.sources());
    })()
      .catch((error) => console.error("knowledge sync failed:", error instanceof Error ? error.message : error))
      .finally(() => {
        this.running = false;
      });
    return { started: true, mode: "local", message: "Sync started. Refresh in a minute to see the result." };
  }
}

/** Asks GitHub Actions to run the sync job (repository_dispatch) — for serverless hosting. */
export class GithubDispatchTrigger implements SyncTrigger {
  constructor(
    private readonly repo: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async trigger(actor: string): Promise<SyncStartResult> {
    const res = await this.fetchImpl(`https://api.github.com/repos/${this.repo}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ event_type: "knowledge-sync", client_payload: { requestedBy: actor } }),
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status !== 204) throw new Error(`GitHub dispatch failed: ${res.status}`);
    return { started: true, mode: "github", message: "Sync requested. It usually takes a few minutes to appear here." };
  }
}

export class UnavailableSyncTrigger implements SyncTrigger {
  async trigger(): Promise<SyncStartResult> {
    return {
      started: false,
      reason: "unavailable",
      message: "Syncing isn't configured on this server. Run `npm run knowledge:sync` where the website checkout lives.",
    };
  }
}
