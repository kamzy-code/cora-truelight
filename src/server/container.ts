import { isProduction } from "@/src/config/env";
import { logger } from "@/src/lib/logger";
import { getLoginPolicies, getRatePolicies } from "@/src/config/limits";
import { getDb } from "@/src/lib/mongodb";
import { getOrCreateVisitor } from "@/src/lib/visitor";
import { ServiceBudget } from "@/src/server/budget/ServiceBudget";
import type { CounterStore } from "@/src/server/counters/CounterStore";
import { MemoryCounterStore } from "@/src/server/counters/MemoryCounterStore";
import { UpstashCounterStore } from "@/src/server/counters/UpstashCounterStore";
import type { FeedbackStore } from "@/src/server/feedback/FeedbackStore";
import { MongoFeedbackStore } from "@/src/server/feedback/MongoFeedbackStore";
import { PublicGuard } from "@/src/server/http/PublicGuard";
import { FixedWindowRateLimiter } from "@/src/server/rateLimit/RateLimiter";
import { DisabledBotVerifier, type BotVerifier } from "@/src/server/security/bot/BotVerifier";
import { TurnstileVerifier } from "@/src/server/security/bot/TurnstileVerifier";
import { hasHumanCookie } from "@/src/server/security/humanSession";
import { getSettings } from "@/src/settings/container";

export interface Container {
  counters: CounterStore;
  rateLimiter: FixedWindowRateLimiter;
  loginPolicies: ReturnType<typeof getLoginPolicies>;
  budget: ServiceBudget;
  botVerifier: BotVerifier;
  /** The human check is in force: Turnstile keys exist AND an admin hasn't switched it off. */
  humanCheckActive(): Promise<boolean>;
  publicGuard: PublicGuard;
  feedbackStore: FeedbackStore;
}

function buildCounters(): CounterStore {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new UpstashCounterStore(url, token);
  if (isProduction()) {
    logger.warn(
      "UPSTASH_REDIS_REST_* not set: rate limits and budgets are per-instance (in-memory) and will NOT be shared across serverless instances."
    );
  }
  return new MemoryCounterStore();
}

function buildBotVerifier(): BotVerifier {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  return secret ? new TurnstileVerifier(secret) : new DisabledBotVerifier();
}

/** Composition root: the only place concrete adapters are chosen from the environment. Everything else depends on interfaces. */
function build(): Container {
  const counters = buildCounters();
  const botVerifier = buildBotVerifier();
  const settings = getSettings().reader;
  const budget = new ServiceBudget(counters, settings);
  const humanCheckActive = async () => botVerifier.enabled && (await settings.current()).humanCheckEnabled;
  const rateLimiter = new FixedWindowRateLimiter(counters);
  const publicGuard = new PublicGuard({
    rateLimiter,
    budget,
    policies: getRatePolicies(),
    resolveVisitor: getOrCreateVisitor,
    botCheckEnabled: humanCheckActive,
    isHuman: (visitor) => hasHumanCookie(visitor.id),
    voiceRequiresBotCheck: isProduction(),
  });
  return {
    counters,
    rateLimiter,
    loginPolicies: getLoginPolicies(),
    budget,
    botVerifier,
    humanCheckActive,
    publicGuard,
    feedbackStore: new MongoFeedbackStore(getDb),
  };
}

declare global {
  var _coraContainer: Container | undefined;
}

/** Cached on globalThis in dev so Next's module reloads don't reset in-memory counters on every request. */
export function getContainer(): Container {
  if (process.env.NODE_ENV === "production") return (cachedProd ??= build());
  return (globalThis._coraContainer ??= build());
}
let cachedProd: Container | undefined;
