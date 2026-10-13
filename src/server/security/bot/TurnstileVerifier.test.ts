import { describe, expect, it, vi } from "vitest";
import { TurnstileVerifier } from "@/src/server/security/bot/TurnstileVerifier";

describe("TurnstileVerifier", () => {
  it("returns true only when Cloudflare reports success, sending secret, token and IP", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) }) as Response);
    const verifier = new TurnstileVerifier("secret", fetchImpl);
    expect(await verifier.verify("tok", "1.2.3.4")).toBe(true);

    const body = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(body.get("secret")).toBe("secret");
    expect(body.get("response")).toBe("tok");
    expect(body.get("remoteip")).toBe("1.2.3.4");
  });

  it("omits remoteip when the address is unknown", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) }) as Response);
    await new TurnstileVerifier("s", fetchImpl).verify("t", "unknown");
    expect(((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams).has("remoteip")).toBe(false);
  });

  it("fails closed on rejection, bad status, or network error", async () => {
    const reject = vi.fn(async () => ({ ok: true, json: async () => ({ success: false }) }) as Response);
    const badStatus = vi.fn(async () => ({ ok: false, json: async () => ({}) }) as Response);
    const boom = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await new TurnstileVerifier("s", reject).verify("t", "1.1.1.1")).toBe(false);
    expect(await new TurnstileVerifier("s", badStatus).verify("t", "1.1.1.1")).toBe(false);
    expect(await new TurnstileVerifier("s", boom).verify("t", "1.1.1.1")).toBe(false);
  });
});
