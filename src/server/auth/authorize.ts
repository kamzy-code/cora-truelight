import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiError } from "@/src/server/http/apiResponse";
import { DISPLAY_COOKIE, isValidDisplayToken } from "@/src/server/auth/displayKey";
import { can, type Permission } from "@/src/server/auth/permissions";
import { readSessionToken, sessionCookieName, type Session } from "@/src/server/auth/session";

export type AuthResult = { ok: true; session: Session | null } | { ok: false; response: NextResponse };

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Reads the signed-in admin (or null) from the request cookies. */
export async function getSession(): Promise<Session | null> {
  return readSessionToken((await cookies()).get(sessionCookieName())?.value);
}

/**
 * CSRF defence for state-changing requests, on top of SameSite=Lax: a browser
 * always sends Origin on cross-site POST/PUT/DELETE, so a mismatch is rejected.
 * (Requests with no Origin — curl, server-to-server — still need the cookie.)
 */
function crossSiteMutation(request: Request): boolean {
  if (SAFE_METHODS.has(request.method)) return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/**
 * Authoritative authorization for an API route — the proxy only filters early
 * and "hiding buttons is not authorization". Call at the top of every
 * protected handler. The `display` permission is also satisfiable by a display
 * link cookie, but only for safe (read) methods.
 */
export async function authorize(request: Request, permission: Permission): Promise<AuthResult> {
  if (crossSiteMutation(request)) return { ok: false, response: apiError(403, "FORBIDDEN", "Cross-site request blocked.") };

  const session = await getSession();
  if (session) {
    return can(session.role, permission)
      ? { ok: true, session }
      : { ok: false, response: apiError(403, "FORBIDDEN", "You don't have access to this.") };
  }

  if (permission === "display" && SAFE_METHODS.has(request.method)) {
    if (isValidDisplayToken((await cookies()).get(DISPLAY_COOKIE)?.value)) return { ok: true, session: null };
  }
  return { ok: false, response: apiError(401, "UNAUTHORIZED", "Please sign in.") };
}
