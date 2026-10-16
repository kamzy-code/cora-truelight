import { NextResponse } from "next/server";
import { passcodeLoginSchema } from "@/src/lib/schemas";
import { logger } from "@/src/lib/logger";
import { isRole } from "@/src/server/auth/permissions";
import { verifyPasscode } from "@/src/server/auth/passcode";
import { passcodeEnabled } from "@/src/server/auth/providers";
import { recordSignIn } from "@/src/server/auth/signInAudit";
import { startSession } from "@/src/server/auth/sessionCookie";
import { throttleLogin, throttleLoginUser } from "@/src/server/auth/loginThrottle";
import { apiError } from "@/src/server/http/apiResponse";
import { getTeam } from "@/src/team/container";

/**
 * Passcode sign-in, two ways:
 *  - WITH a username: a Team member's own passcode (their name goes in the activity log).
 *  - WITHOUT one: the single shared event-laptop passcode from the environment — it needs
 *    no database, so it still works offline.
 */
export async function POST(request: Request) {
  const throttled = await throttleLogin(request);
  if (throttled) return throttled;

  const parsed = passcodeLoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", "Please enter your passcode.");
  const { username, passcode } = parsed.data;

  if (username) {
    const userThrottled = await throttleLoginUser(username);
    if (userThrottled) return userThrottled;
    try {
      const member = await getTeam().service.authenticate(username, passcode);
      if (!member) return apiError(401, "UNAUTHORIZED", "That username or passcode isn't right.");
      const label = member.username ?? member.name;
      await startSession({ email: label, role: member.role, provider: "team", uid: member.id });
      await recordSignIn(label, "team");
      return NextResponse.json({ signedIn: true });
    } catch (error) {
      logger.error("team sign-in failed to complete", error);
      return apiError(503, "UNAVAILABLE", "Sign-in is temporarily unavailable. Please try again.");
    }
  }

  if (!passcodeEnabled()) return apiError(400, "BAD_REQUEST", "Enter your username and passcode.");
  if (!(await verifyPasscode(passcode, process.env.ADMIN_PASSCODE_HASH))) {
    return apiError(401, "UNAUTHORIZED", "That passcode isn't right.");
  }
  const role = process.env.ADMIN_PASSCODE_ROLE;
  const label = process.env.ADMIN_PASSCODE_EMAIL ?? "operator@local";
  await startSession({ email: label, role: isRole(role) ? role : "admin", provider: "passcode" });
  await recordSignIn(label, "passcode");
  return NextResponse.json({ signedIn: true });
}
