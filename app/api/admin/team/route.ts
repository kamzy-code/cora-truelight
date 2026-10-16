import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { teamCreateSchema } from "@/src/lib/schemas";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";
import { getTeam } from "@/src/team/container";
import { isTeamError } from "@/src/team/TeamService";

export async function GET(request: Request) {
  const auth = await authorize(request, "team");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ members: await getTeam().service.list() });
  } catch (error) {
    logger.error("GET /api/admin/team", error);
    return apiError(503, "UNAVAILABLE", "The database is unavailable right now.");
  }
}

/** Creates a member. If they get a passcode it is returned HERE, once, and never again. */
export async function POST(request: Request) {
  const auth = await authorize(request, "team");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  const parsed = teamCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  try {
    const created = await getTeam().service.create(parsed.data, { label: auth.session.email, id: auth.session.uid ?? null });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (isTeamError(error)) return apiError(error.kind === "conflict" ? 409 : 400, "BAD_REQUEST", error.message);
    logger.error("POST /api/admin/team", error);
    return apiError(503, "UNAVAILABLE", "Couldn't add them. Please try again.");
  }
}
