import { describe, expect, it } from "vitest";
import { MemoryCounterStore } from "@/src/server/counters/MemoryCounterStore";
import { FixedWindowRateLimiter } from "@/src/server/rateLimit/RateLimiter";

const policy = { name: "t", limit: 3, windowSeconds: 60 };

describe("FixedWindowRateLimiter", () => {
  it("allows up to the limit, then denies with a retry-after inside the window", async () => {
    const now = 1_000_000;
    const limiter = new FixedWindowRateLimiter(new MemoryCounterStore(() => now), () => now);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await limiter.check(policy, "v1"));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[2].remaining).toBe(0);
    expect(results[3].retryAfterSeconds).toBeGreaterThan(0);
    expect(results[3].retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("counts subjects independently", async () => {
    const limiter = new FixedWindowRateLimiter(new MemoryCounterStore(() => 0), () => 0);
    for (let i = 0; i < 3; i++) await limiter.check(policy, "a");
    expect((await limiter.check(policy, "a")).allowed).toBe(false);
    expect((await limiter.check(policy, "b")).allowed).toBe(true);
  });

  it("resets in the next window", async () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter(new MemoryCounterStore(() => now), () => now);
    for (let i = 0; i < 4; i++) await limiter.check(policy, "a");
    now = 60_000;
    expect((await limiter.check(policy, "a")).allowed).toBe(true);
  });
});
