import { NextResponse } from "next/server";
import { z } from "zod";
import { isRole } from "@/src/server/auth/permissions";
import { verifyPasscode } from "@/src/server/auth/passcode";
import { passcodeEnabled } from "@/src/server/auth/providers";
import { startSession } from "@/src/server/auth/sessionCookie";
import { throttleLogin } from "@/src/server/auth/loginThrottle";
import { apiError } from "@/src/server/http/apiResponse";

const bodySchema = z.object({ passcode: z.string().min(1).max(200) });

/** Offline-capable sign-in for the event laptop: a hashed passcode, no external service involved. */
export async function POST(request: Request) {
  if (!passcodeEnabled()) return apiError(404, "NOT_FOUND", "Passcode sign-in isn't enabled.");

  const throttled = await throttleLogin(request);
  if (throttled) return throttled;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", "Please enter your passcode.");

  if (!(await verifyPasscode(parsed.data.passcode, process.env.ADMIN_PASSCODE_HASH))) {
    return apiError(401, "UNAUTHORIZED", "That passcode isn't right.");
  }

  const role = process.env.ADMIN_PASSCODE_ROLE;
  await startSession({
    email: process.env.ADMIN_PASSCODE_EMAIL ?? "operator@local",
    role: isRole(role) ? role : "admin",
    provider: "passcode",
  });
  return NextResponse.json({ signedIn: true });
}
