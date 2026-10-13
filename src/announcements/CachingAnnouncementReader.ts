import type { ActiveAnnouncementReader, Announcement } from "@/src/announcements/types";

/**
 * Wraps a reader so a chat request doesn't wait on the database every time,
 * and a database outage doesn't stall (or break) chat: on error it serves the
 * last known list. Staleness is bounded by the TTL, and local writes
 * invalidate immediately.
 */
export class CachingAnnouncementReader implements ActiveAnnouncementReader {
  private cached: { at: number; value: Announcement[] } | null = null;

  constructor(
    private readonly inner: ActiveAnnouncementReader,
    private readonly ttlMs = 30_000,
    private readonly clock: () => number = Date.now
  ) {}

  async listActive(now: Date): Promise<Announcement[]> {
    if (this.cached && this.clock() - this.cached.at < this.ttlMs) return this.cached.value;
    try {
      const value = await this.inner.listActive(now);
      this.cached = { at: this.clock(), value };
      return value;
    } catch (error) {
      console.error("announcements: read failed, serving last known list:", error instanceof Error ? error.message : error);
      return this.cached?.value ?? [];
    }
  }

  invalidate(): void {
    this.cached = null;
  }
}
