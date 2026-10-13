import { cookies } from "next/headers";
import { isProduction } from "@/src/config/env";
import { createSessionToken, SESSION_TTL_SECONDS, sessionCookieName, type Session } from "@/src/server/auth/session";

/** Route Handlers only (sets cookies). SameSite=Lax + httpOnly; Secure (and `__Host-`) in production. */
export async function startSession(session: Session): Promise<void> {
  (await cookies()).set(sessionCookieName(), await createSessionToken(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(sessionCookieName());
}
