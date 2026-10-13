import type { CounterStore } from "@/src/server/counters/CounterStore";

interface Entry {
  value: number;
  expiresAt: number;
}

/** Process-local counters. Correct for dev and a single long-running server; NOT shared across serverless instances. */
export class MemoryCounterStore implements CounterStore {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly now: () => number = Date.now) {}

  async increment(key: string, by: number, ttlSeconds: number): Promise<number> {
    this.sweepIfLarge();
    const live = this.live(key);
    const entry = live ?? { value: 0, expiresAt: this.now() + ttlSeconds * 1000 };
    entry.value += by;
    this.entries.set(key, entry);
    return entry.value;
  }

  async get(key: string): Promise<number> {
    return this.live(key)?.value ?? 0;
  }

  private live(key: string): Entry | undefined {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  /** Bounds memory under key churn (many distinct visitors/IPs) without a background timer. */
  private sweepIfLarge(): void {
    if (this.entries.size < 10_000) return;
    const now = this.now();
    for (const [key, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(key);
  }
}
