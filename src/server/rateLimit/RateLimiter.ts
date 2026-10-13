import type { CounterStore } from "@/src/server/counters/CounterStore";

export interface RatePolicy {
  /** Stable name, part of the counter key — renaming a policy resets its counts. */
  name: string;
  limit: number;
  windowSeconds: number;
}

export interface RateDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Fixed-window limiter over any CounterStore: simple, cheap, and atomic with one INCR on Redis. */
export class FixedWindowRateLimiter {
  constructor(
    private readonly counters: CounterStore,
    private readonly now: () => number = Date.now
  ) {}

  async check(policy: RatePolicy, subject: string): Promise<RateDecision> {
    const windowMs = policy.windowSeconds * 1000;
    const now = this.now();
    const windowStart = Math.floor(now / windowMs);
    const used = await this.counters.increment(
      `rl:${policy.name}:${subject}:${windowStart}`,
      1,
      policy.windowSeconds
    );
    const retryAfterSeconds = Math.max(1, Math.ceil(((windowStart + 1) * windowMs - now) / 1000));
    return {
      allowed: used <= policy.limit,
      remaining: Math.max(0, policy.limit - used),
      retryAfterSeconds,
    };
  }
}
