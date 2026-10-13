import { isProduction } from "@/src/config/env";

function requireSecret(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProduction()) throw new Error(`${name} is not set — it is required in production.`);
  return devFallback; // dev convenience only; never reachable in production
}

/** Separate secrets per purpose: leaking one cookie-signing key must not compromise the other. */
export const visitorSecret = () => requireSecret("VISITOR_COOKIE_SECRET", "cora-dev-only-visitor-secret");
export const sessionSecret = () => requireSecret("SESSION_SECRET", "cora-dev-only-session-secret");
