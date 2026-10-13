import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "cora_vid";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

function getSecret(): string {
  const secret = process.env.VISITOR_COOKIE_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("VISITOR_COOKIE_SECRET is not set — required to sign visitor cookies in production.");
  }
  return "cora-dev-only-visitor-secret"; // dev convenience only; never reachable in production
}

function sign(id: string): string {
  return createHmac("sha256", getSecret()).update(id).digest("base64url");
}

function verify(value: string | undefined): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const id = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(id));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return id;
}

export interface Visitor {
  /** Opaque, server-issued id — the only thing a thread/resource id is ever derived from. */
  id: string;
  threadId: string;
  resourceId: string;
}

function toVisitor(id: string): Visitor {
  return { id, threadId: `visitor:${id}`, resourceId: `visitor:${id}` };
}

/**
 * Anonymous per-browser identity: a signed httpOnly cookie. Memory thread/
 * resource ids derive ONLY from this verified value, never from anything the
 * client sends, so one visitor can never read or write another's thread.
 * Route Handlers only (it may set the cookie).
 */
export async function getOrCreateVisitor(): Promise<Visitor> {
  const store = await cookies();
  const existing = verify(store.get(COOKIE_NAME)?.value);
  if (existing) return toVisitor(existing);

  const id = randomUUID();
  store.set(COOKIE_NAME, `${id}.${sign(id)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return toVisitor(id);
}

/**
 * Binds a piece of text to the visitor it was generated for. The speak
 * endpoint only voices text carrying a valid token, so it can't be used as a
 * free text-to-speech service for arbitrary strings (ElevenLabs credits are
 * the scarcest resource in the system) — only CORA's own answers to this
 * visitor can be spoken. Stateless: no storage lookup needed to check it.
 */
export function speechTokenFor(visitor: Visitor, text: string): string {
  return createHmac("sha256", getSecret()).update(`speech:${visitor.id}\n${text}`).digest("base64url");
}

export function isValidSpeechToken(visitor: Visitor, text: string, token: string): boolean {
  const expected = Buffer.from(speechTokenFor(visitor, text));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
