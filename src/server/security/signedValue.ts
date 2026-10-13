import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 helpers. `purpose` is mixed into every MAC (domain separation)
 * so a value signed for one use — say a visitor cookie — can never be
 * replayed as another, like a human-verification token.
 */

export function mac(purpose: string, data: string, secret: string): string {
  return createHmac("sha256", secret).update(`${purpose}\n${data}`).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** `payload.signature` — the payload stays readable, but cannot be altered without the secret. */
export function signValue(purpose: string, payload: string, secret: string): string {
  return `${payload}.${mac(purpose, payload, secret)}`;
}

export function verifyValue(purpose: string, signed: string | undefined, secret: string): string | null {
  if (!signed) return null;
  const dot = signed.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = signed.slice(0, dot);
  return safeEqual(signed.slice(dot + 1), mac(purpose, payload, secret)) ? payload : null;
}
