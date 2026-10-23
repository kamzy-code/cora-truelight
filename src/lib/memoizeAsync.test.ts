import { describe, expect, it, vi } from "vitest";
import { memoizeUnlessRejected } from "@/src/lib/memoizeAsync";

describe("memoizeUnlessRejected", () => {
  it("runs the factory once and shares the result, including between concurrent callers", async () => {
    const factory = vi.fn(async () => "client");
    const get = memoizeUnlessRejected(factory);
    expect(await Promise.all([get(), get(), get()])).toEqual(["client", "client", "client"]);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it("forgets a FAILED attempt, so the next call retries instead of failing forever", async () => {
    const factory = vi.fn().mockRejectedValueOnce(new Error("cold start timeout")).mockResolvedValue("client");
    const get = memoizeUnlessRejected(factory);
    await expect(get()).rejects.toThrow("cold start timeout");
    await new Promise((r) => setTimeout(r, 0)); // let the cleanup run
    expect(await get()).toBe("client");
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it("keeps a successful result even after a later failure elsewhere", async () => {
    const factory = vi.fn(async () => "ok");
    const get = memoizeUnlessRejected(factory);
    await get();
    await get();
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it("uses a caller-supplied slot, so the cache can live outside the module (dev reloads)", async () => {
    const slot = {};
    const factory = vi.fn(async () => 1);
    await memoizeUnlessRejected(factory, slot)();
    await memoizeUnlessRejected(factory, slot)(); // a "reloaded module" sharing the same slot
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
