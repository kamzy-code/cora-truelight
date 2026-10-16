import { describe, expect, it, vi } from "vitest";
import type { Visitor } from "@/src/lib/visitor";
import { PublicGuard, type PublicGuardDeps } from "@/src/server/http/PublicGuard";
import type { ServiceStatus } from "@/src/server/budget/ServiceBudget";

const visitor: Visitor = { id: "v1", threadId: "visitor:v1", resourceId: "visitor:v1" };
const request = new Request("http://localhost/api", { headers: { "x-real-ip": "9.9.9.9" } });
const policy = (name: string, limit = 5) => ({ name, limit, windowSeconds: 60 });

function make(overrides: Partial<PublicGuardDeps> & { status?: ServiceStatus } = {}) {
  const { status = { tier: "full", voiceAvailable: true }, ...rest } = overrides;
  const deps: PublicGuardDeps = {
    rateLimiter: { check: vi.fn(async () => ({ allowed: true, remaining: 1, retryAfterSeconds: 5 })) },
    budget: { status: vi.fn(async () => status), reserve: vi.fn(async () => true) },
    policies: {
      chat: { visitor: [policy("cv")], ip: [policy("ci")] },
      tts: { visitor: [policy("tv")], ip: [] },
      stt: { visitor: [policy("sv")], ip: [] },
      read: { visitor: [], ip: [policy("ri")] },
      verify: { visitor: [], ip: [policy("vi")] },
      feedback: { visitor: [policy("fv")], ip: [] },
    },
    resolveVisitor: async () => visitor,
    botCheckEnabled: async () => false,
    isHuman: async () => true,
    voiceRequiresBotCheck: false,
    ...rest,
  };
  return { guard: new PublicGuard(deps), deps };
}

async function body(r: Response) {
  return r.json();
}

describe("PublicGuard", () => {
  it("admits a normal chat request, rate-limits per visitor and per IP, and reserves LLM budget", async () => {
    const { guard, deps } = make();
    const result = await guard.check(request, "chat");
    expect(result).toMatchObject({ ok: true, ip: "9.9.9.9", visitor });
    expect(deps.rateLimiter.check).toHaveBeenCalledWith(expect.objectContaining({ name: "cv" }), "v1");
    expect(deps.rateLimiter.check).toHaveBeenCalledWith(expect.objectContaining({ name: "ci" }), "9.9.9.9");
    expect(deps.budget.reserve).toHaveBeenCalledWith("llm", 1);
  });

  it("returns 503 OFFLINE for AI requests when the tier is offline, but still serves reads", async () => {
    const { guard } = make({ status: { tier: "offline", voiceAvailable: false } });
    const denied = await guard.check(request, "chat");
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.response.status).toBe(503);
      expect((await body(denied.response)).code).toBe("OFFLINE");
    }
    expect((await guard.check(request, "read")).ok).toBe(true);
  });

  it("blocks voice when unavailable, without touching rate limits or budget", async () => {
    const { guard, deps } = make({ status: { tier: "text_only", voiceAvailable: false } });
    const denied = await guard.check(request, "tts", { cost: 50 });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect((await body(denied.response)).code).toBe("VOICE_UNAVAILABLE");
    expect(deps.rateLimiter.check).not.toHaveBeenCalled();
    expect(deps.budget.reserve).not.toHaveBeenCalled();
  });

  it("fails closed for voice when a bot check is required but none is configured", async () => {
    const { guard } = make({ voiceRequiresBotCheck: true, botCheckEnabled: async () => false });
    const denied = await guard.check(request, "stt");
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect((await body(denied.response)).code).toBe("VOICE_UNAVAILABLE");
  });

  it("demands human verification when the bot check is on and the visitor hasn't passed it", async () => {
    const { guard } = make({ botCheckEnabled: async () => true, isHuman: async () => false });
    const denied = await guard.check(request, "chat");
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.response.status).toBe(403);
      expect((await body(denied.response)).code).toBe("VERIFICATION_REQUIRED");
    }
  });

  it("returns 429 with the longest Retry-After when any policy is exceeded", async () => {
    const check = vi
      .fn()
      .mockResolvedValueOnce({ allowed: true, remaining: 0, retryAfterSeconds: 3 })
      .mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 42 });
    const { guard, deps } = make({ rateLimiter: { check } });
    const denied = await guard.check(request, "chat");
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.response.status).toBe(429);
      expect(denied.response.headers.get("Retry-After")).toBe("42");
      expect((await body(denied.response)).code).toBe("RATE_LIMITED");
    }
    expect(deps.budget.reserve).not.toHaveBeenCalled(); // a rate-limited request never spends budget
  });

  it("denies when the spend cap is hit mid-flight, with a code matching the resource", async () => {
    const llm = make();
    (llm.deps.budget.reserve as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    const a = await llm.guard.check(request, "chat");
    if (!a.ok) expect((await body(a.response)).code).toBe("OFFLINE");

    const tts = make();
    (tts.deps.budget.reserve as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    const b = await tts.guard.check(request, "tts", { cost: 80 });
    if (!b.ok) expect((await body(b.response)).code).toBe("VOICE_UNAVAILABLE");
    expect(tts.deps.budget.reserve).toHaveBeenCalledWith("tts", 80);
  });

  it("describe() reports the tier, effective voice availability and verification state", async () => {
    const { guard } = make({ botCheckEnabled: async () => true, isHuman: async () => false, voiceRequiresBotCheck: true });
    expect(await guard.describe(visitor)).toEqual({
      tier: "full",
      voiceAvailable: true,
      verification: { required: true, verified: false },
    });
    const noBot = make({ voiceRequiresBotCheck: true, botCheckEnabled: async () => false });
    expect((await noBot.guard.describe(visitor)).voiceAvailable).toBe(false);
  });

  it("stops demanding the human check the moment an admin switches it off — and then blocks voice in production", async () => {
    let on = true;
    const { guard } = make({ botCheckEnabled: async () => on, isHuman: async () => false, voiceRequiresBotCheck: true });
    const blocked = await guard.check(request, "chat");
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect((await body(blocked.response)).code).toBe("VERIFICATION_REQUIRED");

    on = false;
    expect((await guard.check(request, "chat")).ok).toBe(true); // text chat flows (rate limits still apply)
    const voice = await guard.check(request, "tts", { cost: 10 });
    expect(voice.ok).toBe(false); // voice fails closed without a human check in production
    if (!voice.ok) expect((await body(voice.response)).code).toBe("VOICE_UNAVAILABLE");
  });
});
