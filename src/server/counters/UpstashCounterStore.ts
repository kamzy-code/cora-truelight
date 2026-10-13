import type { CounterStore } from "@/src/server/counters/CounterStore";

type RedisCommand = (string | number)[];

/**
 * Upstash Redis over its REST API — plain fetch, no client dependency, safe on
 * serverless/edge. INCRBY + EXPIRE NX run in one pipeline so the TTL is set
 * exactly once, when the counter is created, and is never extended by later hits.
 */
export class UpstashCounterStore implements CounterStore {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async increment(key: string, by: number, ttlSeconds: number): Promise<number> {
    const [incr] = await this.pipeline([
      ["INCRBY", key, by],
      ["EXPIRE", key, ttlSeconds, "NX"],
    ]);
    return Number(incr);
  }

  async get(key: string): Promise<number> {
    const [value] = await this.pipeline([["GET", key]]);
    return value === null || value === undefined ? 0 : Number(value);
  }

  private async pipeline(commands: RedisCommand[]): Promise<unknown[]> {
    const res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash request failed: ${res.status}`);
    const results = (await res.json()) as { result?: unknown; error?: string }[];
    return results.map((r) => {
      if (r.error) throw new Error(`Upstash command error: ${r.error}`);
      return r.result;
    });
  }
}
