import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { getKnowledge } from "@/src/knowledge/container";
import { getAnnouncements } from "@/src/announcements/container";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";

export async function POST(request: Request) {
  const auth = await authorize(request, "knowledge");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  try {
    const result = await getKnowledge().syncTrigger.trigger(auth.session.email);
    if (result.started) {
      await getAnnouncements()
        .audit.record({ at: new Date().toISOString(), actor: auth.session.email, action: "knowledge.sync", entity: "knowledge", entityId: result.mode, summary: "Sync requested" })
        .catch(() => {});
    }
    return NextResponse.json(result, { status: result.started ? 202 : result.reason === "already_running" ? 409 : 501 });
  } catch (error) {
    logger.error("POST /api/admin/knowledge/sync", error);
    return apiError(502, "UPSTREAM_FAILED", "Couldn't start the sync. Check the sync configuration.");
  }
}
