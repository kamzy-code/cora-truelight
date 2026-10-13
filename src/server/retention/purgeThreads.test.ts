import { describe, expect, it } from "vitest";
import { purgeStaleThreads, type ThreadStore } from "@/src/server/retention/purgeThreads";

const NOW = new Date("2026-11-30T00:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

function store(threads: { id: string; updatedAt: Date }[], failOn: string[] = []) {
  const deleted: string[] = [];
  const impl: ThreadStore = {
    listThreads: async () => ({ threads }),
    deleteThread: async (id) => {
      if (failOn.includes(id)) throw new Error("db");
      deleted.push(id);
    },
  };
  return { impl, deleted };
}

describe("purgeStaleThreads", () => {
  const threads = [
    { id: "visitor:old", updatedAt: daysAgo(45) },
    { id: "visitor:recent", updatedAt: daysAgo(3) },
    { id: "visitor:edge", updatedAt: daysAgo(29) },
    { id: "live-event", updatedAt: daysAgo(400) }, // operator thread — must never be touched
  ];

  it("deletes only visitor threads idle past the retention period, never the operator thread", async () => {
    const { impl, deleted } = store(threads);
    const result = await purgeStaleThreads(impl, { olderThanDays: 30, now: NOW });
    expect(deleted).toEqual(["visitor:old"]);
    expect(result).toMatchObject({ considered: 3, deleted: ["visitor:old"], failed: [] });
  });

  it("dry-run reports what would go without deleting anything", async () => {
    const { impl, deleted } = store(threads);
    const result = await purgeStaleThreads(impl, { olderThanDays: 30, now: NOW, dryRun: true });
    expect(result.deleted).toEqual(["visitor:old"]);
    expect(deleted).toEqual([]);
  });

  it("keeps going when one deletion fails and reports it", async () => {
    const more = [...threads, { id: "visitor:old2", updatedAt: daysAgo(60) }];
    const { impl, deleted } = store(more, ["visitor:old"]);
    const result = await purgeStaleThreads(impl, { olderThanDays: 30, now: NOW });
    expect(result.failed).toEqual(["visitor:old"]);
    expect(deleted).toEqual(["visitor:old2"]);
  });
});
