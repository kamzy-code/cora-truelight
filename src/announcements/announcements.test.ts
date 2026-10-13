import { describe, expect, it, vi } from "vitest";
import { AnnouncementError, AnnouncementService } from "@/src/announcements/AnnouncementService";
import { CachingAnnouncementReader } from "@/src/announcements/CachingAnnouncementReader";
import { MemoryAnnouncementStore } from "@/src/announcements/MemoryAnnouncementStore";
import { selectActive, type Announcement } from "@/src/announcements/types";
import { MemoryAuditLog } from "@/src/server/audit/AuditLog";

const NOW = new Date("2026-11-12T10:00:00Z");
function make(now = NOW) {
  const store = new MemoryAnnouncementStore();
  const audit = new MemoryAuditLog();
  const onChange = vi.fn();
  return { store, audit, onChange, service: new AnnouncementService(store, audit, onChange, () => now) };
}

describe("selectActive", () => {
  const base = { body: "b", createdAt: "x", createdBy: "u", updatedAt: "x", updatedBy: "u" };
  const a = (over: Partial<Announcement>): Announcement => ({ id: "1", title: "t", status: "published", publishedAt: "2026-11-12T08:00:00Z", expiresAt: null, ...base, ...over });

  it("includes only published, started, unexpired announcements, newest first", () => {
    const list = [
      a({ id: "old", publishedAt: "2026-11-11T00:00:00Z" }),
      a({ id: "new", publishedAt: "2026-11-12T09:00:00Z" }),
      a({ id: "draft", status: "draft" }),
      a({ id: "archived", status: "archived" }),
      a({ id: "future", publishedAt: "2026-11-13T00:00:00Z" }),
      a({ id: "expired", expiresAt: "2026-11-12T09:59:59Z" }),
      a({ id: "stillLive", expiresAt: "2026-11-12T10:00:01Z" }),
    ];
    expect(selectActive(list, NOW).map((x) => x.id)).toEqual(["new", "stillLive", "old"]);
  });
});

describe("AnnouncementService", () => {
  it("creates a draft that is not live, recording author and audit", async () => {
    const { service, store, audit } = make();
    const created = await service.create({ title: " Session moved ", body: " Now 6 PM " }, "pastor@x.org", false);
    expect(created).toMatchObject({ title: "Session moved", body: "Now 6 PM", status: "draft", publishedAt: null, createdBy: "pastor@x.org" });
    expect(await store.listActive(NOW)).toEqual([]);
    expect(audit.entries[0]).toMatchObject({ action: "announcement.create", actor: "pastor@x.org" });
  });

  it("publishes with a publication time, makes it live, and signals the cache to refresh", async () => {
    const { service, store, onChange } = make();
    const created = await service.create({ title: "T", body: "B" }, "a@x.org", true);
    expect(created.publishedAt).toBe(NOW.toISOString());
    expect((await store.listActive(NOW)).map((x) => x.id)).toEqual([created.id]);
    expect(onChange).toHaveBeenCalled();
  });

  it("archiving removes it from the live set but keeps the record", async () => {
    const { service, store } = make();
    const created = await service.create({ title: "T", body: "B" }, "a@x.org", true);
    await service.setStatus(created.id, "archived", "b@x.org");
    expect(await store.listActive(NOW)).toEqual([]);
    expect((await store.get(created.id))?.updatedBy).toBe("b@x.org");
  });

  it("rejects publishing something whose expiry has already passed, and malformed expiry dates", async () => {
    const { service } = make();
    await expect(service.create({ title: "T", body: "B", expiresAt: "2026-11-01T00:00:00Z" }, "a", true)).rejects.toThrow(AnnouncementError);
    await expect(service.create({ title: "T", body: "B", expiresAt: "not a date" }, "a", false)).rejects.toThrow(/valid date/);
  });

  it("reports not_found for unknown ids", async () => {
    await expect(make().service.update("nope", { title: "T", body: "B" }, "a")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("does not fail an edit if the audit log is down", async () => {
    const { store } = make();
    const failingAudit = { record: async () => { throw new Error("db down"); }, recent: async () => [] };
    const service = new AnnouncementService(store, failingAudit, () => {}, () => NOW);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(service.create({ title: "T", body: "B" }, "a", true)).resolves.toMatchObject({ status: "published" });
  });
});

describe("CachingAnnouncementReader", () => {
  it("serves from cache within the TTL and refetches after it", async () => {
    let t = 0;
    const inner = { listActive: vi.fn(async () => []) };
    const reader = new CachingAnnouncementReader(inner, 1000, () => t);
    await reader.listActive(NOW);
    await reader.listActive(NOW);
    expect(inner.listActive).toHaveBeenCalledTimes(1);
    t = 1001;
    await reader.listActive(NOW);
    expect(inner.listActive).toHaveBeenCalledTimes(2);
  });

  it("serves the last known list when the database fails, and [] if it never succeeded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let t = 0;
    const good = [{ id: "1" } as Announcement];
    const inner = { listActive: vi.fn().mockResolvedValueOnce(good).mockRejectedValue(new Error("down")) };
    const reader = new CachingAnnouncementReader(inner, 10, () => t);
    expect(await reader.listActive(NOW)).toBe(good);
    t = 100;
    expect(await reader.listActive(NOW)).toBe(good); // stale beats broken
    const cold = new CachingAnnouncementReader({ listActive: async () => { throw new Error("down"); } }, 10, () => 0);
    expect(await cold.listActive(NOW)).toEqual([]);
  });

  it("invalidate() forces the next read to refetch", async () => {
    const inner = { listActive: vi.fn(async () => []) };
    const reader = new CachingAnnouncementReader(inner, 60_000, () => 0);
    await reader.listActive(NOW);
    reader.invalidate();
    await reader.listActive(NOW);
    expect(inner.listActive).toHaveBeenCalledTimes(2);
  });
});
