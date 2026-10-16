import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";
import { getTeam } from "@/src/team/container";
import { isTeamError } from "@/src/team/TeamService";

/** Issues a fresh generated passcode (returned once) and immediately invalidates the old one. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "team");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  try {
    const { id } = await params;
    const result = await getTeam().service.resetPasscode(id, { label: auth.session.email, id: auth.session.uid ?? null });
    return NextResponse.json(result);
  } catch (error) {
    if (isTeamError(error)) return apiError(error.kind === "not_found" ? 404 : 400, error.kind === "not_found" ? "NOT_FOUND" : "BAD_REQUEST", error.message);
    logger.error("POST /api/admin/team/[id]/reset-passcode", error);
    return apiError(503, "UNAVAILABLE", "Couldn't reset the passcode. Please try again.");
  }
}
