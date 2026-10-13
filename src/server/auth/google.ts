import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const JWKS_URL = new URL("https://www.googleapis.com/oauth2/v3/certs");
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** Short-lived cookie carrying the signed OAuth transaction between /start and /callback. */
export const OAUTH_COOKIE = "cora_oauth";
export const OAUTH_COOKIE_PATH = "/api/admin/auth/google";

export interface OAuthTransaction {
  state: string;
  verifier: string;
  nonce: string;
  /** Where to send the admin after login (validated with safeNext before use). */
  next: string;
}

const random = () => randomBytes(32).toString("base64url");

/** Fresh anti-CSRF `state`, PKCE `code_verifier`, and ID-token `nonce` for one login attempt. */
export function newTransaction(next: string): OAuthTransaction {
  return { state: random(), verifier: random(), nonce: random(), next };
}

export function buildAuthUrl(config: { clientId: string; redirectUri: string }, tx: OAuthTransaction): string {
  const url = new URL(AUTH_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email",
    state: tx.state,
    nonce: tx.nonce,
    code_challenge: createHash("sha256").update(tx.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export async function exchangeCode(
  config: { clientId: string; clientSecret: string; redirectUri: string },
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const res = await fetchImpl(TOKEN_ENDPOINT, {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  const body = (await res.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("Google did not return an ID token.");
  return body.id_token;
}

let defaultJwks: JWTVerifyGetKey | undefined;

/**
 * Verifies the ID token's signature (Google's published keys), issuer, audience,
 * expiry and nonce, and requires a verified email. Returns the email, or throws.
 * `getKey` is injectable so tests can supply their own key.
 */
export async function verifyIdToken(
  idToken: string,
  expected: { clientId: string; nonce: string },
  getKey: JWTVerifyGetKey = (defaultJwks ??= createRemoteJWKSet(JWKS_URL))
): Promise<string> {
  const { payload } = await jwtVerify(idToken, getKey, { issuer: ISSUERS, audience: expected.clientId });
  if (payload.nonce !== expected.nonce) throw new Error("ID token nonce mismatch.");
  if (payload.email_verified !== true || typeof payload.email !== "string") {
    throw new Error("Google account email is not verified.");
  }
  return payload.email.toLowerCase();
}

/** Only same-site admin destinations are allowed after login — never an arbitrary URL (open-redirect guard). */
export function safeNext(next: string | null | undefined): string {
  if (next && /^\/(admin|operator|display)(\/[\w-]+)*$/.test(next)) return next;
  return "/admin";
}
