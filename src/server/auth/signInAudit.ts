import { logger } from "@/src/lib/logger";
import { getAudit } from "@/src/server/audit/container";
import type { LoginProvider } from "@/src/server/auth/session";

const HOW: Record<LoginProvider, string> = { google: "Google", team: "passcode", passcode: "the shared event passcode" };

/** Records who signed in, how, and when. Best-effort: a logging failure must never block a valid sign-in (the event laptop may have no database). */
export async function recordSignIn(label: string, provider: LoginProvider): Promise<void> {
  try {
    await getAudit().record({ at: new Date().toISOString(), actor: label, action: "auth.login", entity: "auth", entityId: provider, summary: `Signed in with ${HOW[provider]}` });
  } catch (error) {
    logger.warn("could not record sign-in", error);
  }
}
