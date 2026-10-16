import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { teamPatchSchema } from "@/src/lib/schemas";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";
import { getTeam } from "@/src/team/container";
import { isTeamError } from "@/src/team/TeamService";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "team");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  const parsed = teamPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  try {
    const { id } = await params;
    const member = await getTeam().service.update(id, parsed.data, { label: auth.session.email, id: auth.session.uid ?? null });
    return NextResponse.json({ member });
  } catch (error) {
    if (isTeamError(error)) {
      const status = error.kind === "not_found" ? 404 : error.kind === "forbidden" ? 403 : error.kind === "conflict" ? 409 : 400;
      return apiError(status, status === 404 ? "NOT_FOUND" : status === 403 ? "FORBIDDEN" : "BAD_REQUEST", error.message);
    }
    logger.error("PATCH /api/admin/team/[id]", error);
    return apiError(503, "UNAVAILABLE", "Couldn't save the change. Please try again.");
  }
}
