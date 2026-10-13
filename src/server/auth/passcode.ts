import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 32;
const MIN_LENGTH = 12;

/**
 * Salted scrypt hash, stored as `scrypt:<salt>:<hash>` (base64url). `:` rather than `$` because Next's env loader expands `$VAR`, which would silently corrupt the value. Lets the
 * offline event laptop authenticate with no external service while keeping the
 * secret out of the environment in plain text.
 */
export async function hashPasscode(passcode: string): Promise<string> {
  if (passcode.length < MIN_LENGTH) throw new Error(`Passcode must be at least ${MIN_LENGTH} characters.`);
  const salt = randomBytes(16);
  const hash = await scrypt(passcode, salt, KEY_LENGTH);
  return `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

export async function verifyPasscode(passcode: string, stored: string | undefined): Promise<boolean> {
  if (!stored) return false;
  const [scheme, saltB64, hashB64] = stored.split(":");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64url");
  const actual = await scrypt(passcode, Buffer.from(saltB64, "base64url"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
