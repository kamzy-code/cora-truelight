import { getUserLoginPolicies } from "@/src/config/limits";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";
import { getClientIp } from "@/src/server/security/clientIp";
import type { NextResponse } from "next/server";

/** Applies the per-IP sign-in limits; returns a 429 response when exceeded, else null. */
export async function throttleLogin(request: Request): Promise<NextResponse | null> {
  const { rateLimiter, loginPolicies } = getContainer();
  const ip = getClientIp(request.headers);
  const decisions = await Promise.all(loginPolicies.map((p) => rateLimiter.check(p, ip)));
  const denied = decisions.filter((d) => !d.allowed);
  if (denied.length === 0) return null;
  return apiError(429, "RATE_LIMITED", "Too many sign-in attempts. Please wait and try again.", {
    retryAfterSeconds: Math.max(...denied.map((d) => d.retryAfterSeconds)),
  });
}

/** Limits attempts against one specific username (case-insensitive), whichever IP they come from. */
export async function throttleLoginUser(username: string): Promise<NextResponse | null> {
  const { rateLimiter } = getContainer();
  const subject = username.trim().toLowerCase();
  const decisions = await Promise.all(getUserLoginPolicies().map((p) => rateLimiter.check(p, subject)));
  const denied = decisions.filter((d) => !d.allowed);
  if (denied.length === 0) return null;
  return apiError(429, "RATE_LIMITED", "Too many sign-in attempts for that username. Please wait and try again.", {
    retryAfterSeconds: Math.max(...denied.map((d) => d.retryAfterSeconds)),
  });
}
