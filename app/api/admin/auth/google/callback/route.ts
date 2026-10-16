import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { roleForEmail } from "@/src/server/auth/allowlist";
import { exchangeCode, OAUTH_COOKIE, OAUTH_COOKIE_PATH, safeNext, verifyIdToken, type OAuthTransaction } from "@/src/server/auth/google";
import { appOrigin, googleConfig } from "@/src/server/auth/providers";
import { recordSignIn } from "@/src/server/auth/signInAudit";
import { startSession } from "@/src/server/auth/sessionCookie";
import { getTeam } from "@/src/team/container";
import { sessionSecret } from "@/src/server/security/secrets";
import { safeEqual, verifyValue } from "@/src/server/security/signedValue";

function loginRedirect(request: Request, error: string): NextResponse {
  const url = new URL("/admin/login", appOrigin(request));
  url.searchParams.set("error", error);
  const response = NextResponse.redirect(url);
  response.cookies.delete({ name: OAUTH_COOKIE, path: OAUTH_COOKIE_PATH });
  return response;
}

function readTransaction(request: Request): OAuthTransaction | null {
  const raw = request.headers.get("cookie")?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${OAUTH_COOKIE}=`));
  const payload = verifyValue("oauth", raw?.slice(OAUTH_COOKIE.length + 1), sessionSecret());
  if (!payload) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString()) as OAuthTransaction;
  } catch {
    return null;
  }
}

/**
 * Finishes Google sign-in. Every step must pass: the state matches the one we
 * issued (CSRF), Google's code exchange succeeds with our PKCE verifier, the
 * ID token's signature/issuer/audience/nonce are valid, and the verified email
 * is on the allowlist. Anything else returns to the login page with a generic
 * error — never revealing which check failed.
 */
export async function GET(request: Request) {
  const google = googleConfig();
  const params = new URL(request.url).searchParams;
  const tx = readTransaction(request);
  const code = params.get("code");
  const state = params.get("state");

  if (!google || !tx || !code || !state || !safeEqual(state, tx.state)) return loginRedirect(request, "failed");

  try {
    const redirectUri = `${appOrigin(request)}/api/admin/auth/google/callback`;
    const idToken = await exchangeCode({ ...google, redirectUri }, code, tx.verifier);
    const email = await verifyIdToken(idToken, { clientId: google.clientId, nonce: tx.nonce });
    // A Team record for this email governs (so deactivating someone really blocks them, even if they're
    // also in the environment allowlist); with no record, the environment allowlist decides.
    const record = await getTeam().service.findByEmail(email).catch(() => null);
    if (record && !record.active) return loginRedirect(request, "not_allowed");
    const role = record ? record.role : roleForEmail(process.env.ADMIN_ALLOWLIST, email);
    if (!role) return loginRedirect(request, "not_allowed");

    await startSession({ email, role, provider: "google", ...(record ? { uid: record.id } : {}) });
    await recordSignIn(email, "google");
    const response = NextResponse.redirect(new URL(safeNext(tx.next), appOrigin(request)));
    response.cookies.delete({ name: OAUTH_COOKIE, path: OAUTH_COOKIE_PATH });
    return response;
  } catch (error) {
    logger.error("Google sign-in failed", error);
    return loginRedirect(request, "failed");
  }
}
