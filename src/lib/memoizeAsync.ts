export interface PromiseSlot<T> {
  promise?: Promise<T>;
}

/**
 * Runs `factory` once and shares the result — but if it FAILS, forgets it, so the next caller retries.
 * Plain `cached ??= factory()` caches a rejected promise forever: one transient failure (a slow cold start, a
 * network blip) would then break every later call for the life of the process.
 * `slot` lets a caller keep the cache somewhere that survives module reloads (e.g. globalThis in dev).
 */
export function memoizeUnlessRejected<T>(factory: () => Promise<T>, slot: PromiseSlot<T> = {}): () => Promise<T> {
  return () => {
    if (!slot.promise) {
      const attempt = factory();
      slot.promise = attempt;
      attempt.catch(() => {
        if (slot.promise === attempt) slot.promise = undefined;
      });
    }
    return slot.promise;
  };
}
