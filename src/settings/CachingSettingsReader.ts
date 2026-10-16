import type { RuntimeSettings, SettingsReader } from "@/src/settings/types";

/**
 * Settings are read on every public request, so they're cached briefly. A
 * change in the same process takes effect immediately (invalidate); on other
 * serverless instances within the TTL. If the database is unreachable the last
 * known settings keep being used — and with none yet, the environment defaults —
 * so a database hiccup can never silently switch voice on or maintenance off.
 */
export class CachingSettingsReader implements SettingsReader {
  private cached: { at: number; value: RuntimeSettings } | null = null;

  constructor(
    private readonly inner: SettingsReader,
    private readonly fallback: () => RuntimeSettings,
    private readonly ttlMs = 10_000,
    private readonly clock: () => number = Date.now
  ) {}

  async current(): Promise<RuntimeSettings> {
    if (this.cached && this.clock() - this.cached.at < this.ttlMs) return this.cached.value;
    try {
      const value = await this.inner.current();
      this.cached = { at: this.clock(), value };
      return value;
    } catch (error) {
      console.error("settings: read failed, using last known values:", error instanceof Error ? error.message : error);
      return this.cached?.value ?? this.fallback();
    }
  }

  invalidate(): void {
    this.cached = null;
  }
}
