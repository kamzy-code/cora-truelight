import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { changePasscodeSchema } from "@/src/lib/schemas";
import { requireSession } from "@/src/server/auth/authorize";
import { throttleLoginUser } from "@/src/server/auth/loginThrottle";
import { apiError } from "@/src/server/http/apiResponse";
import { getTeam } from "@/src/team/container";
import { isTeamError } from "@/src/team/TeamService";

/** Lets a signed-in Team member choose their own passcode (they must know the current one). */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;
  if (!auth.session.uid) return apiError(403, "FORBIDDEN", "Your sign-in (shared passcode or Google) has no personal passcode to change here.");

  const parsed = changePasscodeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  // Guessing the "current passcode" here is still password guessing — same per-person limit as sign-in.
  const throttled = await throttleLoginUser(auth.session.email);
  if (throttled) return throttled;

  try {
    await getTeam().service.changeOwnPasscode(auth.session.uid, parsed.data.current, parsed.data.next);
    return NextResponse.json({ changed: true });
  } catch (error) {
    if (isTeamError(error)) return apiError(error.kind === "forbidden" ? 403 : 400, error.kind === "forbidden" ? "FORBIDDEN" : "BAD_REQUEST", error.message);
    logger.error("POST /api/admin/account/passcode", error);
    return apiError(503, "UNAVAILABLE", "Couldn't change the passcode. Please try again.");
  }
}
