import type { Role } from "@/src/server/auth/permissions";
import type { ActiveMemberReader, TeamStore } from "@/src/team/types";

type Entry = { at: number; value: { role: Role } | null };

/**
 * Every admin request from a Team member re-checks that they are still active
 * and uses their CURRENT role — that's what makes deactivating someone (or
 * demoting them) take effect at once instead of when their 8-hour session ends.
 * Cached briefly per member so it isn't a database read on every request;
 * changes made in this process invalidate immediately, other instances within
 * the TTL. On a database error the last known answer is used; with none, the
 * error propagates and the caller decides (the session check then trusts the
 * signed session rather than locking everyone out during an outage).
 */
export class CachingMemberReader implements ActiveMemberReader {
  private readonly cache = new Map<string, Entry>();

  constructor(
    private readonly store: Pick<TeamStore, "get">,
    private readonly ttlMs = 15_000,
    private readonly clock: () => number = Date.now
  ) {}

  async getActive(id: string): Promise<{ role: Role } | null> {
    const hit = this.cache.get(id);
    if (hit && this.clock() - hit.at < this.ttlMs) return hit.value;
    try {
      const member = await this.store.get(id);
      const value = member && member.active ? { role: member.role } : null;
      this.cache.set(id, { at: this.clock(), value });
      return value;
    } catch (error) {
      if (hit) return hit.value;
      throw error;
    }
  }

  invalidate(id?: string): void {
    if (id) this.cache.delete(id);
    else this.cache.clear();
  }
}
