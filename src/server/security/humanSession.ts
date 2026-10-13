import { cookies } from "next/headers";
import { isProduction } from "@/src/config/env";
import { signValue, verifyValue } from "@/src/server/security/signedValue";
import { visitorSecret } from "@/src/server/security/secrets";

const COOKIE_NAME = "cora_human";
const PURPOSE = "human";
const TTL_SECONDS = 60 * 60; // re-verify hourly

/** Remembers a passed human check — bound to the visitor id so the cookie can't be lent to another browser's session. */
export async function issueHumanCookie(visitorId: string): Promise<void> {
  const expiresAt = Date.now() + TTL_SECONDS * 1000;
  (await cookies()).set(COOKIE_NAME, signValue(PURPOSE, `${visitorId}:${expiresAt}`, visitorSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function hasHumanCookie(visitorId: string): Promise<boolean> {
  const payload = verifyValue(PURPOSE, (await cookies()).get(COOKIE_NAME)?.value, visitorSecret());
  if (!payload) return false;
  const [id, expiresAt] = payload.split(":");
  return id === visitorId && Number(expiresAt) > Date.now();
}
