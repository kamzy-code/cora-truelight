import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { isProduction } from "@/src/config/env";
import { mac, safeEqual, signValue, verifyValue } from "@/src/server/security/signedValue";
import { visitorSecret } from "@/src/server/security/secrets";

const COOKIE_NAME = "cora_vid";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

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
  const existing = verifyValue("visitor", store.get(COOKIE_NAME)?.value, visitorSecret());
  if (existing) return toVisitor(existing);

  const id = randomUUID();
  store.set(COOKIE_NAME, signValue("visitor", id, visitorSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return toVisitor(id);
}

/**
 * Binds a piece of text to the visitor it was generated for. The speak and
 * feedback endpoints only act on text carrying a valid token, so they can't
 * be used as a free text-to-speech service or a free-text spam channel —
 * only CORA's own answers to this visitor qualify. Stateless: no lookup.
 */
export function answerTokenFor(visitor: Visitor, text: string): string {
  return mac(`answer:${visitor.id}`, text, visitorSecret());
}

export function isValidAnswerToken(visitor: Visitor, text: string, token: string): boolean {
  return safeEqual(answerTokenFor(visitor, text), token);
}
