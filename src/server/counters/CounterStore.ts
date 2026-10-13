/**
 * The one storage primitive rate limiting and spend budgeting both need: an
 * atomic, expiring counter. Everything above depends on this interface, not
 * on Redis or memory (dependency inversion), so the backing store is a
 * deployment decision — in-process for dev/single instance, Redis when many
 * serverless instances must share counts.
 */
export interface CounterStore {
  /** Atomically adds `by`; a counter created by this call expires after `ttlSeconds`. Returns the new total. */
  increment(key: string, by: number, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<number>;
}
