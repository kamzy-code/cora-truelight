import { describe, expect, it, vi } from "vitest";
import { GithubDispatchTrigger, LocalSyncTrigger, UnavailableSyncTrigger } from "@/src/knowledge/sync/SyncTrigger";
import type { IngestionPipeline } from "@/src/knowledge/IngestionPipeline";

describe("LocalSyncTrigger", () => {
  it("starts a background run, refuses a second while one is running, and allows another after it finishes", async () => {
    let finish!: () => void;
    const run = vi.fn(() => new Promise((resolve) => { finish = () => resolve({}); }));
    const trigger = new LocalSyncTrigger(() => ({ run }) as unknown as IngestionPipeline, () => []);

    expect(await trigger.trigger()).toMatchObject({ started: true, mode: "local" });
    expect(await trigger.trigger()).toMatchObject({ started: false, reason: "already_running" });
    await new Promise((r) => setTimeout(r, 0)); // the pipeline is built asynchronously now; let the run actually begin
    finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(await trigger.trigger()).toMatchObject({ started: true });
    await new Promise((r) => setTimeout(r, 0)); // the second run begins asynchronously too
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("releases the lock even when the run fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const trigger = new LocalSyncTrigger(() => ({ run: async () => { throw new Error("boom"); } }) as unknown as IngestionPipeline, () => []);
    await trigger.trigger();
    await new Promise((r) => setTimeout(r, 0));
    expect((await trigger.trigger()).started).toBe(true);
  });
});

describe("GithubDispatchTrigger", () => {
  it("posts a repository_dispatch with bearer auth and treats 204 as success", async () => {
    const fetchImpl = vi.fn(async () => ({ status: 204 }) as Response);
    const result = await new GithubDispatchTrigger("org/repo", "tok", fetchImpl).trigger("a@x.org");
    expect(result).toMatchObject({ started: true, mode: "github" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.github.com/repos/org/repo/dispatches");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toMatchObject({ event_type: "knowledge-sync", client_payload: { requestedBy: "a@x.org" } });
  });
  it("throws on any other status so the API can report the failure", async () => {
    await expect(new GithubDispatchTrigger("o/r", "t", vi.fn(async () => ({ status: 404 }) as Response)).trigger("a")).rejects.toThrow(/404/);
  });
});

describe("UnavailableSyncTrigger", () => {
  it("explains how to sync manually", async () => {
    expect(await new UnavailableSyncTrigger().trigger()).toMatchObject({ started: false, reason: "unavailable" });
  });
});
