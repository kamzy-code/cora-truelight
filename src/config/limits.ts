import { intEnv } from "@/src/config/env";
import type { RatePolicy } from "@/src/server/rateLimit/RateLimiter";

/**
 * Abuse limits for the public surface. Every policy can be tuned without a
 * code change via `RATE_<NAME>="<limit>/<windowSeconds>"` (e.g.
 * RATE_CHAT_VISITOR_SHORT=15/600). Visitor limits stop one browser from
 * hammering; IP limits catch cookie-clearing — they're looser because a
 * church or event venue can put many real people behind one address.
 */
function policy(name: string, fallbackLimit: number, fallbackWindowSeconds: number): RatePolicy {
  const raw = process.env[`RATE_${name.toUpperCase()}`];
  const [limitRaw, windowRaw] = raw?.split("/") ?? [];
  const limit = Number.parseInt(limitRaw ?? "", 10);
  const windowSeconds = Number.parseInt(windowRaw ?? "", 10);
  return {
    name,
    limit: Number.isFinite(limit) && limit > 0 ? limit : fallbackLimit,
    windowSeconds: Number.isFinite(windowSeconds) && windowSeconds > 0 ? windowSeconds : fallbackWindowSeconds,
  };
}

export type PublicRequestKind = "chat" | "tts" | "stt" | "read" | "verify" | "feedback";

export function getRatePolicies(): Record<PublicRequestKind, { visitor: RatePolicy[]; ip: RatePolicy[] }> {
  return {
    chat: {
      visitor: [policy("chat_visitor_short", 15, 600), policy("chat_visitor_day", 100, 86_400)],
      ip: [policy("chat_ip_short", 60, 600)],
    },
    // Voice is the expensive path (ElevenLabs credits), so it is stricter than chat.
    tts: { visitor: [policy("tts_visitor_hour", 20, 3_600)], ip: [policy("tts_ip_hour", 100, 3_600)] },
    stt: { visitor: [policy("stt_visitor_hour", 20, 3_600)], ip: [policy("stt_ip_hour", 100, 3_600)] },
    read: { visitor: [], ip: [policy("read_ip_short", 300, 600)] },
    verify: { visitor: [], ip: [policy("verify_ip_short", 20, 600)] },
    feedback: { visitor: [policy("feedback_visitor_hour", 10, 3_600)], ip: [policy("feedback_ip_hour", 60, 3_600)] },
  };
}

/**
 * Global spend ceilings. The ElevenLabs credit pool is shared with on-stage
 * event use, so these are deliberately small defaults; hitting one degrades
 * service (voice off, then text off) instead of failing at the provider.
 */
export function getBudgetCaps() {
  return {
    llmRequestsPerDay: intEnv("BUDGET_LLM_DAILY_REQUESTS", 1_000),
    ttsCharsPerMonth: intEnv("BUDGET_TTS_MONTHLY_CHARS", 3_000),
    sttRequestsPerMonth: intEnv("BUDGET_STT_MONTHLY_REQUESTS", 100),
  };
}

/** Brute-force limits for admin sign-in, per client IP. Tight on purpose: real admins sign in a handful of times a day. */
export function getLoginPolicies(): RatePolicy[] {
  return [policy("login_ip_short", 5, 600), policy("login_ip_day", 30, 86_400)];
}

/** Per-USERNAME sign-in limit, on top of the per-IP one: stops a spread-out attack on one person's passcode. */
export function getUserLoginPolicies(): RatePolicy[] {
  return [policy("login_user_short", 5, 600)];
}
