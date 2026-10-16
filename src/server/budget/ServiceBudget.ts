import type { CounterStore } from "@/src/server/counters/CounterStore";
import type { RuntimeSettings, SettingsReader } from "@/src/settings/types";

/** full: everything on · text_only: voice paused · offline: AI paused, show the static fallback. */
export type ServiceTier = "full" | "text_only" | "offline";
export type MeteredResource = "llm" | "tts" | "stt";

export interface ServiceStatus {
  tier: ServiceTier;
  voiceAvailable: boolean;
}

const DAY_SECONDS = 86_400;
const MONTH_SECONDS = 31 * DAY_SECONDS;

/**
 * Tracks spend against global caps and derives the current service tier.
 * Degrades in steps — voice first, then the AI itself — so running out of a
 * provider's credits is a planned, visible state rather than a surprise
 * failure, and credits stay in reserve for event day.
 */
export class ServiceBudget {
  constructor(
    private readonly counters: CounterStore,
    private readonly settings: SettingsReader,
    private readonly now: () => Date = () => new Date()
  ) {}

  async status(): Promise<ServiceStatus> {
    const settings = await this.settings.current();
    if (settings.maintenance || (await this.exhausted("llm", settings))) {
      return { tier: "offline", voiceAvailable: false };
    }
    const voiceAvailable =
      settings.voiceEnabled && !(await this.exhausted("tts", settings)) && !(await this.exhausted("stt", settings));
    return { tier: voiceAvailable ? "full" : "text_only", voiceAvailable };
  }

  /** Counts `amount` against the resource; false once its cap is passed (the caller must not make the paid call). */
  async reserve(resource: MeteredResource, amount = 1): Promise<boolean> {
    const settings = await this.settings.current();
    const total = await this.counters.increment(this.key(resource), amount, this.ttl(resource));
    return total <= this.cap(resource, settings);
  }

  /** How much of each budget has been used in the current day/month — for the admin Settings page. */
  async usage(): Promise<Record<MeteredResource, number>> {
    const [llm, tts, stt] = await Promise.all((["llm", "tts", "stt"] as const).map((r) => this.counters.get(this.key(r))));
    return { llm, tts, stt };
  }

  private async exhausted(resource: MeteredResource, settings: RuntimeSettings): Promise<boolean> {
    return (await this.counters.get(this.key(resource))) >= this.cap(resource, settings);
  }

  private cap(resource: MeteredResource, settings: RuntimeSettings): number {
    return { llm: settings.caps.llmRequestsPerDay, tts: settings.caps.ttsCharsPerMonth, stt: settings.caps.sttRequestsPerMonth }[resource];
  }

  private ttl(resource: MeteredResource): number {
    return resource === "llm" ? DAY_SECONDS : MONTH_SECONDS;
  }

  private key(resource: MeteredResource): string {
    const iso = this.now().toISOString();
    const period = resource === "llm" ? iso.slice(0, 10) : iso.slice(0, 7); // day vs month bucket
    return `budget:${resource}:${period}`;
  }
}
