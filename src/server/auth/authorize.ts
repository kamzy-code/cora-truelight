import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiError } from "@/src/server/http/apiResponse";
import { DISPLAY_COOKIE, isValidDisplayToken } from "@/src/server/auth/displayKey";
import { can, type Permission } from "@/src/server/auth/permissions";
import { readSessionToken, sessionCookieName, type Session } from "@/src/server/auth/session";
import { getTeam } from "@/src/team/container";

export type AuthResult = { ok: true; session: Session | null } | { ok: false; response: NextResponse };

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Reads the signed-in admin (or null) from the request cookies. For Team members
 * the signed session is only the starting point: they must still be ACTIVE, and
 * their CURRENT role wins over the one in the cookie — so deactivating or demoting
 * someone takes effect on their very next request, not when their session expires.
 * (If the team database can't be reached and nothing is cached, the signed session
 * is trusted rather than locking everyone out during an outage.)
 */
export async function getSession(): Promise<Session | null> {
  const session = await readSessionToken((await cookies()).get(sessionCookieName())?.value);
  if (!session?.uid) return session;
  try {
    const member = await getTeam().reader.getActive(session.uid);
    return member ? { ...session, role: member.role } : null;
  } catch {
    return session;
  }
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
/** Any signed-in person (no particular permission) — e.g. changing your own passcode. Same CSRF protection. */
export async function requireSession(request: Request): Promise<AuthResult> {
  if (crossSiteMutation(request)) return { ok: false, response: apiError(403, "FORBIDDEN", "Cross-site request blocked.") };
  const session = await getSession();
  return session ? { ok: true, session } : { ok: false, response: apiError(401, "UNAUTHORIZED", "Please sign in.") };
}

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
