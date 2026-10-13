import type { CounterStore } from "@/src/server/counters/CounterStore";

/** full: everything on · text_only: voice paused · offline: AI paused, show the static fallback. */
export type ServiceTier = "full" | "text_only" | "offline";
export type MeteredResource = "llm" | "tts" | "stt";

export interface BudgetCaps {
  llmRequestsPerDay: number;
  ttsCharsPerMonth: number;
  sttRequestsPerMonth: number;
}

export interface BudgetSwitches {
  /** Manual master switch — flips the whole public AI to the fallback (e.g. mid-incident). */
  maintenance: boolean;
  /** PUBLIC_VOICE_ENABLED — voice ships off until the ElevenLabs plan can carry it. */
  voiceEnabled: boolean;
}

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
    private readonly caps: BudgetCaps,
    private readonly switches: BudgetSwitches,
    private readonly now: () => Date = () => new Date()
  ) {}

  async status(): Promise<ServiceStatus> {
    if (this.switches.maintenance || (await this.exhausted("llm"))) {
      return { tier: "offline", voiceAvailable: false };
    }
    const voiceAvailable =
      this.switches.voiceEnabled && !(await this.exhausted("tts")) && !(await this.exhausted("stt"));
    return { tier: voiceAvailable ? "full" : "text_only", voiceAvailable };
  }

  /** Counts `amount` against the resource; false once its cap is passed (the caller must not make the paid call). */
  async reserve(resource: MeteredResource, amount = 1): Promise<boolean> {
    const total = await this.counters.increment(this.key(resource), amount, this.ttl(resource));
    return total <= this.cap(resource);
  }

  private async exhausted(resource: MeteredResource): Promise<boolean> {
    return (await this.counters.get(this.key(resource))) >= this.cap(resource);
  }

  private cap(resource: MeteredResource): number {
    return { llm: this.caps.llmRequestsPerDay, tts: this.caps.ttsCharsPerMonth, stt: this.caps.sttRequestsPerMonth }[
      resource
    ];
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
