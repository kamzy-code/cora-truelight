import { signValue, verifyValue } from "@/src/server/security/signedValue";
import { sessionSecret } from "@/src/server/security/secrets";

export const DISPLAY_COOKIE = "cora_display";
const PURPOSE = "display";
export const DISPLAY_TTL_DAYS = 30;

/**
 * A long-lived, view-only credential for the stage display. The projector or
 * OBS browser source can't complete a login, so an admin mints a link whose
 * token unlocks only the display page and the read-only library it renders —
 * never the operator console or any write endpoint.
 */
export function issueDisplayToken(now = Date.now(), days = DISPLAY_TTL_DAYS): string {
  return signValue(PURPOSE, String(now + days * 86_400_000), sessionSecret());
}

export function isValidDisplayToken(token: string | undefined, now = Date.now()): boolean {
  const expiresAt = Number(verifyValue(PURPOSE, token, sessionSecret()));
  return Number.isFinite(expiresAt) && expiresAt > now;
}
