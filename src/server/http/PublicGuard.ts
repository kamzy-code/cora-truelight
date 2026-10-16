import type { NextResponse } from "next/server";
import type { PublicRequestKind } from "@/src/config/limits";
import type { Visitor } from "@/src/lib/visitor";
import type { RateDecision, RatePolicy } from "@/src/server/rateLimit/RateLimiter";
import type { MeteredResource, ServiceStatus } from "@/src/server/budget/ServiceBudget";
import { apiError } from "@/src/server/http/apiResponse";
import { getClientIp } from "@/src/server/security/clientIp";

// The guard depends on these narrow capabilities, not on concrete classes (interface segregation + DI).
export interface RateChecker {
  check(policy: RatePolicy, subject: string): Promise<RateDecision>;
}
export interface BudgetGate {
  status(): Promise<ServiceStatus>;
  reserve(resource: MeteredResource, amount?: number): Promise<boolean>;
}

export interface PublicGuardDeps {
  rateLimiter: RateChecker;
  budget: BudgetGate;
  policies: Record<PublicRequestKind, { visitor: RatePolicy[]; ip: RatePolicy[] }>;
  resolveVisitor: () => Promise<Visitor>;
  /** True when the human check is currently in force (keys configured AND not switched off by an admin). */
  botCheckEnabled: () => Promise<boolean>;
  isHuman: (visitor: Visitor) => Promise<boolean>;
  /** Fail closed for voice if there is no bot check at all (production default). */
  voiceRequiresBotCheck: boolean;
}

export type GuardResult = { ok: true; visitor: Visitor; ip: string } | { ok: false; response: NextResponse };

const AI_KINDS = new Set<PublicRequestKind>(["chat", "tts", "stt"]);
const RESERVES: Partial<Record<PublicRequestKind, MeteredResource>> = { chat: "llm", tts: "tts", stt: "stt" };

/**
 * The single admission check in front of every public endpoint, in order:
 * service tier → human verification → rate limits → spend reservation.
 * Cheap, local rejections run before anything that costs money or touches
 * a provider, and routes stay thin: they ask the guard, then do their job.
 */
export class PublicGuard {
  constructor(private readonly deps: PublicGuardDeps) {}

  async check(
    request: Request,
    kind: PublicRequestKind,
    options: { cost?: number; visitor?: Visitor } = {}
  ): Promise<GuardResult> {
    const visitor = options.visitor ?? (await this.deps.resolveVisitor());
    const ip = getClientIp(request.headers);
    const isAi = AI_KINDS.has(kind);
    const isVoice = kind === "tts" || kind === "stt";
    const botCheckOn = await this.deps.botCheckEnabled();

    if (isAi) {
      const status = await this.deps.budget.status();
      if (status.tier === "offline") {
        return this.deny(apiError(503, "OFFLINE", "CORA is taking a short break. Please check back soon."));
      }
      if (isVoice && (!status.voiceAvailable || (this.deps.voiceRequiresBotCheck && !botCheckOn))) {
        return this.deny(apiError(503, "VOICE_UNAVAILABLE", "Voice isn't available right now — you can still type."));
      }
      if (botCheckOn && !(await this.deps.isHuman(visitor))) {
        return this.deny(apiError(403, "VERIFICATION_REQUIRED", "Please complete the quick check to continue."));
      }
    }

    const limited = await this.rateLimit(kind, visitor, ip);
    if (limited) return this.deny(limited);

    const resource = RESERVES[kind];
    if (resource && !(await this.deps.budget.reserve(resource, options.cost ?? 1))) {
      return this.deny(
        resource === "llm"
          ? apiError(503, "OFFLINE", "CORA is taking a short break. Please check back soon.")
          : apiError(503, "VOICE_UNAVAILABLE", "Voice isn't available right now — you can still type.")
      );
    }

    return { ok: true, visitor, ip };
  }

  /** What the UI needs to know before the visitor tries anything: tier, whether voice is truly usable, and whether a human check is pending. */
  async describe(visitor: Visitor): Promise<{
    tier: ServiceStatus["tier"];
    voiceAvailable: boolean;
    verification: { required: boolean; verified: boolean };
  }> {
    const status = await this.deps.budget.status();
    const botCheckOn = await this.deps.botCheckEnabled();
    const voiceAvailable = status.voiceAvailable && !(this.deps.voiceRequiresBotCheck && !botCheckOn);
    return {
      tier: status.tier,
      voiceAvailable,
      verification: {
        required: botCheckOn,
        verified: botCheckOn ? await this.deps.isHuman(visitor) : true,
      },
    };
  }

  private async rateLimit(kind: PublicRequestKind, visitor: Visitor, ip: string): Promise<NextResponse | null> {
    const { visitor: visitorPolicies, ip: ipPolicies } = this.deps.policies[kind];
    const decisions = await Promise.all([
      ...visitorPolicies.map((p) => this.deps.rateLimiter.check(p, visitor.id)),
      ...ipPolicies.map((p) => this.deps.rateLimiter.check(p, ip)),
    ]);
    const denied = decisions.filter((d) => !d.allowed);
    if (denied.length === 0) return null;
    return apiError(429, "RATE_LIMITED", "You're sending messages quickly — please wait a moment and try again.", {
      retryAfterSeconds: Math.max(...denied.map((d) => d.retryAfterSeconds)),
    });
  }

  private deny(response: NextResponse): GuardResult {
    return { ok: false, response };
  }
}
