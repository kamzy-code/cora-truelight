import { NextResponse } from "next/server";
import { isProduction } from "@/src/config/env";
import { buildAuthUrl, newTransaction, OAUTH_COOKIE, OAUTH_COOKIE_PATH, safeNext } from "@/src/server/auth/google";
import { appOrigin, googleConfig } from "@/src/server/auth/providers";
import { throttleLogin } from "@/src/server/auth/loginThrottle";
import { apiError } from "@/src/server/http/apiResponse";
import { sessionSecret } from "@/src/server/security/secrets";
import { signValue } from "@/src/server/security/signedValue";

/** Begins Google sign-in: stashes state + PKCE verifier + nonce in a short-lived signed cookie, then redirects. */
export async function GET(request: Request) {
  const google = googleConfig();
  if (!google) return apiError(404, "NOT_FOUND", "Google sign-in isn't enabled.");

  const throttled = await throttleLogin(request);
  if (throttled) return throttled;

  const tx = newTransaction(safeNext(new URL(request.url).searchParams.get("next")));
  const redirectUri = `${appOrigin(request)}/api/admin/auth/google/callback`;
  const response = NextResponse.redirect(buildAuthUrl({ clientId: google.clientId, redirectUri }, tx));
  response.cookies.set(OAUTH_COOKIE, signValue("oauth", Buffer.from(JSON.stringify(tx)).toString("base64url"), sessionSecret()), {
    httpOnly: true,
    sameSite: "lax", // must accompany the top-level redirect back from Google
    secure: isProduction(),
    path: OAUTH_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
