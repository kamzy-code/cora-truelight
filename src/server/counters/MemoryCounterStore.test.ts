import { describe, expect, it } from "vitest";
import { MemoryCounterStore } from "@/src/server/counters/MemoryCounterStore";

describe("MemoryCounterStore", () => {
  it("accumulates and reads back", async () => {
    const store = new MemoryCounterStore(() => 0);
    expect(await store.increment("k", 1, 60)).toBe(1);
    expect(await store.increment("k", 4, 60)).toBe(5);
    expect(await store.get("k")).toBe(5);
    expect(await store.get("missing")).toBe(0);
  });

  it("expires counters after their TTL and starts fresh", async () => {
    let now = 0;
    const store = new MemoryCounterStore(() => now);
    await store.increment("k", 3, 10);
    now = 9_999;
    expect(await store.get("k")).toBe(3);
    now = 10_000;
    expect(await store.get("k")).toBe(0);
    expect(await store.increment("k", 1, 10)).toBe(1);
  });

  it("does not extend the TTL on later increments", async () => {
    let now = 0;
    const store = new MemoryCounterStore(() => now);
    await store.increment("k", 1, 10);
    now = 8_000;
    await store.increment("k", 1, 10); // would be 18s if it extended
    now = 10_000;
    expect(await store.get("k")).toBe(0);
  });
});
