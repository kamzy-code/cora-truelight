import { NextResponse, type NextRequest } from "next/server";
import { isProduction } from "@/src/config/env";
import { DISPLAY_COOKIE, DISPLAY_TTL_DAYS, isValidDisplayToken } from "@/src/server/auth/displayKey";
import { can } from "@/src/server/auth/permissions";
import { readSessionToken, sessionCookieName } from "@/src/server/auth/session";

/**
 * First line of defence for the admin/event surfaces: cheap, early rejection
 * before a page renders or a handler runs. It is NOT the authority — every
 * protected route handler calls authorize() itself, so removing or bypassing
 * this file never opens an endpoint.
 *
 *  - pages  → redirect to /admin/login
 *  - APIs   → 401 JSON
 *  - /display additionally accepts a view-only display link (token → cookie).
 */
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // Sign-in itself must be reachable while signed out.
  if (pathname === "/admin/login" || pathname.startsWith("/api/admin/auth/")) return NextResponse.next();

  if (pathname === "/display") {
    const token = searchParams.get("token");
    if (token && isValidDisplayToken(token)) {
      const clean = request.nextUrl.clone();
      clean.searchParams.delete("token"); // keep the credential out of history, logs and Referer
      const response = NextResponse.redirect(clean);
      response.cookies.set(DISPLAY_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction(),
        path: "/",
        maxAge: DISPLAY_TTL_DAYS * 86_400,
      });
      return response;
    }
  }

  const session = await readSessionToken(request.cookies.get(sessionCookieName())?.value);
  const displayAllowed =
    (pathname === "/display" || (pathname === "/api/library" && request.method === "GET")) &&
    isValidDisplayToken(request.cookies.get(DISPLAY_COOKIE)?.value);

  // Signed in, but is this role even allowed on the event pages? (Editors manage content, not the stage.)
  // Role in the cookie can be a few minutes stale, so this is only an early filter — handlers re-check the live role.
  if (session && (pathname.startsWith("/operator") || pathname.startsWith("/display")) && !can(session.role, "operator")) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  if (session || displayAllowed) return NextResponse.next();

  if (isApi) {
    return NextResponse.json({ error: "Please sign in.", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const login = new URL("/admin/login", request.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/operator/:path*",
    "/display/:path*",
    "/admin/:path*",
    "/api/admin/:path*",
    "/api/conversations/:path*",
    "/api/responses/:path*",
    "/api/audio-files/:path*",
    "/api/library/:path*",
    "/api/live-ai/:path*",
  ],
};
