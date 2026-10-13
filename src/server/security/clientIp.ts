/**
 * Best-effort caller address for rate limiting. Prefers headers set by the
 * platform edge (Vercel overwrites them, so a client cannot forge them there);
 * the generic X-Forwarded-For fallback is only trustworthy behind a proxy you
 * control — documented in the runbook.
 */
export function getClientIp(headers: Headers): string {
  const candidate =
    headers.get("x-vercel-forwarded-for") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0] ??
    "";
  const ip = candidate.trim();
  return ip.length > 0 && ip.length <= 64 ? ip : "unknown";
}
