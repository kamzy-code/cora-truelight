import { describe, expect, it, vi } from "vitest";
import { UpstashCounterStore } from "@/src/server/counters/UpstashCounterStore";

function fakeFetch(body: unknown, ok = true) {
  return vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response);
}

describe("UpstashCounterStore", () => {
  it("pipelines INCRBY + EXPIRE NX with bearer auth and returns the new total", async () => {
    const fetchImpl = fakeFetch([{ result: 7 }, { result: 1 }]);
    const store = new UpstashCounterStore("https://x.upstash.io/", "tok", fetchImpl);
    expect(await store.increment("k", 2, 60)).toBe(7);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://x.upstash.io/pipeline");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual([
      ["INCRBY", "k", 2],
      ["EXPIRE", "k", 60, "NX"],
    ]);
  });

  it("reads a missing key as 0", async () => {
    const store = new UpstashCounterStore("https://x", "t", fakeFetch([{ result: null }]));
    expect(await store.get("nope")).toBe(0);
  });

  it("throws on HTTP failure and on command errors (callers decide how to degrade)", async () => {
    await expect(new UpstashCounterStore("https://x", "t", fakeFetch({}, false)).get("k")).rejects.toThrow();
    await expect(
      new UpstashCounterStore("https://x", "t", fakeFetch([{ error: "WRONGTYPE" }])).get("k")
    ).rejects.toThrow(/WRONGTYPE/);
  });
});
