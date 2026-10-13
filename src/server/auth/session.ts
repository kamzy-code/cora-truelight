import { jwtVerify, SignJWT } from "jose";
import { isProduction } from "@/src/config/env";
import { isRole, type Role } from "@/src/server/auth/permissions";
import { sessionSecret } from "@/src/server/security/secrets";

export type LoginProvider = "google" | "passcode";

export interface Session {
  email: string;
  role: Role;
  provider: LoginProvider;
}

const ISSUER = "cora";
const AUDIENCE = "cora-admin";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

/** `__Host-` pins the cookie to this exact origin over HTTPS (no Domain, Path=/); it needs Secure, so dev over plain http uses a plain name. */
export const sessionCookieName = () => (isProduction() ? "__Host-cora_admin" : "cora_admin");

const key = () => new TextEncoder().encode(sessionSecret());

export async function createSessionToken(session: Session): Promise<string> {
  return new SignJWT({ role: session.role, provider: session.provider })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.email)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

/** Returns null for anything that isn't a currently-valid session we issued — never throws. */
export async function readSessionToken(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, audience: AUDIENCE, algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || !isRole(payload.role)) return null;
    const provider = payload.provider === "google" || payload.provider === "passcode" ? payload.provider : null;
    return provider ? { email: payload.sub, role: payload.role, provider } : null;
  } catch {
    return null;
  }
}
